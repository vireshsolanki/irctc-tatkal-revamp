# Sarvam AI — Reference for Platform 10

Source: Sarvam MCP read-only code tools (`sarvam_code_*`) only. No web search, no live API calls. Compiled 2026-09-03.
Base URL for all REST endpoints: `https://api.sarvam.ai`. Get a key at https://dashboard.sarvam.ai/login (new accounts get ₹1000 free credit).

Auth header confirmed via live-verified snippets for STT, TTS, Translate, and LLM: **`api-subscription-key: <SARVAM_API_KEY>`** (not `Authorization: Bearer`). Not independently re-confirmed by a snippet for Transliterate / LID / Text Analytics / Vision / Pronunciation-dictionary, but the API reference tool returned the same header name for those too — treat as the same header across the whole API.

---

## 1. Which model for what (decision table)

| Use case (Platform 10 feature) | Endpoint | Model | Notes |
|---|---|---|---|
| Voice booking assistant, Hindi, noisy phone audio | `/speech-to-text` | `saaras:v3` | Recommender's pick; `mode=transcribe`, `language_code=hi-IN` or `unknown` for auto-detect |
| Understand user's spoken query and get English text for the planner LLM | `/speech-to-text` | `saaras:v3`, `mode=translate` | Replaces deprecated `/speech-to-text-translate` (saaras:v2.5) |
| Detect which Indian language the user typed (chat box) | `/text-lid` | n/a (LID model) | Recommender heuristic didn't match this phrasing at all — use the endpoint directly. 11 languages only, 1000-char input cap |
| Multilingual chat "planner" agent (incl. Hinglish / code-mixed) | `/v1/chat/completions` | `sarvam-105b` | Sole current chat model (sarvam-30b deprecated). OpenAI-compatible; supports `tools`/`tool_choice`, `stream:true`, and `response_format:{"type":"json_object"}` — all validated as accepted schema fields (see §validate results) |
| Translate short UI strings to 10 Indian languages | `/translate` | `mayura:v1` (recommender's pick) or `sarvam-translate:v1` for broader 22-lang coverage | `mode="modern-colloquial"` is the recommended default mode for UI copy |
| Transliterate station/train names EN → Devanagari (etc.) | `/transliterate` | (single model, no `model` param in schema) | `source_language_code`/`target_language_code`, `spoken_form` for TTS-friendly rendering |
| Read out a booking confirmation in Tamil / Hindi / Bengali / Marathi / Telugu | `/text-to-speech` | `bulbul:v3` | Default speaker `priya`; only 11 languages supported (see §5) |
| Low-latency streaming voice reply (TTS) | not exposed via `sarvam_code_api_reference` | — | See §"Streaming" gotcha below — a runtime tool (`sarvam_tools_tts_stream`) exists, implying a streaming TTS capability, but this read-only tool returns no endpoint/schema for it |
| **Live mic → partial transcripts (the planner's voice input)** | `wss://api.sarvam.ai/speech-to-text-realtime/ws` | `saaras:v3-realtime` | **Documented in §2c from Sarvam's live docs.** `language_code=auto`, `stream_type=fast`, server VAD, `prompt` with station names. Billed per second of audio |
| Long audio (voicemail, call recording > 30s) | `/speech-to-text/job/init` → poll | `saaras:v3` | Async batch flow: init → PUT audio to Azure Blob SAS URL → poll job status |
| Extract text from a scanned ticket/ID/document | `/doc-digitization/job/v1` | Sarvam Vision (3B VLM) | Async job pipeline, max 10 pages/doc, output as ZIP (md/html/json) |
| Structured yes/no or classification answers over free text (e.g. "did the booking fail?") | `/text-analytics` | n/a | multipart; each question needs `id`, `text`, `type` |

---

## 2. Speech-to-Text (Saaras)

- **Endpoint**: `POST /speech-to-text`
- **Auth**: `api-subscription-key` header
- **Content-Type**: `multipart/form-data`
- **Model**: `saaras:v3` (recommended/current). `saarika:v2` is invalid (confirmed by `validate_request` — rejected with "invalid for STT", fix → use `saaras:v3`).

### Request (multipart fields)
| Field | Type | Required | Notes |
|---|---|---|---|
| `file` | binary | **yes** | Audio: wav, mp3, ogg, flac, m4a, webm, aac, opus, amr, wma |
| `model` | string | yes | `saaras:v3` |
| `mode` | string | no | `transcribe` (default) \| `translate` \| `verbatim` \| `translit` \| `codemix` (codemix is **saaras:v3 only**) |
| `language_code` | string | no | BCP-47 code, or `"unknown"` for auto-detect |
| `with_timestamps` | bool | no | word-level timestamps |
| `input_audio_codec` | string | no | `pcm_s16le` \| `pcm_l16` \| `pcm_raw` — **required if sending raw PCM**, and PCM must be 16 kHz |

### Response
```json
{
  "transcript": "string",
  "language_code": "string (detected, if input was 'unknown')",
  "language_probability": 0.98,
  "diarized_transcript": null,
  "timestamps": null
}
```

### Limits / gotchas
- **Max ~30s of audio** for the synchronous endpoint. For longer audio (call recordings, voicemails) use the async job flow (`/speech-to-text/job/init`, see §2b).
- File-size / sample-rate caps beyond "PCM must be 16kHz": **not in MCP reference**.
- Diarization: field exists in response (`diarized_transcript`) but no `with_diarization`-equivalent request flag was returned for `/speech-to-text` itself (that flag only appeared on the deprecated `/speech-to-text-translate`). How to *request* diarization on `/speech-to-text`: **not in MCP reference**.
- `mode=codemix` is explicitly saaras:v3-only — good fit for Hinglish voice input.
- `validate_request` confirmed `{model: saaras:v3, language_code: unknown, mode: codemix, with_timestamps: true}` is schema-valid (only warns that `file` must be attached separately as multipart).

### 2a. Speech-to-Text-Translate (Saaras v2.5) — DEPRECATED
- **Endpoint**: `POST /speech-to-text-translate`
- **Model**: `saaras:v2.5` — **deprecated**; migrate to `/speech-to-text` with `model=saaras:v3, mode=translate`.
- Request: `file` (binary, required), `model`, `with_diarization` (bool).
- Response: `{ "transcript": "string (always English)", "language_code": "detected source language" }`.
- `validate_request` accepted `{model: "saaras:v2.5"}` as schema-valid (no error) — it's not yet hard-blocked, just flagged deprecated in the reference notes. **Do not build new code against this endpoint.**

### 2b. Async batch STT (long audio)
- **Endpoint**: `POST /speech-to-text/job/init`, `application/json`
- Request: `{ model, with_timestamps, language_code (optional) }`
- Response: `{ job_id, input_storage_path (Azure Blob SAS URL — PUT audio here), output_storage_path (SAS URL — poll for results), storage_container_type: "Azure" }`
- Flow: `init` → `PUT` audio bytes to `input_storage_path` → poll `/speech-to-text/job/status?job_id=...` (status endpoint name inferred from the reference's "notes" field, not independently returned as its own schema — treat the exact status-poll path as **not fully confirmed in MCP reference**, though `/speech-to-text/job/init`'s notes state it explicitly).

### 2c. Real-time streaming STT (`saaras:v3-realtime`) — from Sarvam live docs, 2026-09-03

> Source: https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/realtime-api and
> https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/realtime/ws (fetched directly; the MCP
> reference tools have no entry for this endpoint). **This is the endpoint Platform 10 should use for the
> mic-first planner**: partial transcripts stream while the user is still speaking, server-side VAD ends the
> turn, and `mode` can be switched mid-session without reconnecting.

**Which STT API when** (Sarvam's own guidance, https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/which-api-to-use):

| Situation | API | Trait |
|---|---|---|
| Short clip ≤30 s, one round-trip (tap-to-record, release-to-send) | REST `/speech-to-text` (§2) | Simplest; all audio formats |
| Live mic, partial transcripts, barge-in, voice agent | **Realtime websocket** (this section) | Lowest latency; raw PCM only; mid-call reconfig |
| Recordings up to 2 h, speaker labels | Batch job (§2b) | Only one with diarization |
| Legacy `/speech-to-text/transcribe/ws` | WebSocket (legacy) | Superseded by realtime — do not start new work on it |

**Connection**

- URL: `wss://api.sarvam.ai/speech-to-text-realtime/ws` (`GET /speech-to-text-realtime/ws` upgrade)
- Auth: header `api-subscription-key: <key>` from a server; **from a browser** pass the key as the websocket
  subprotocol `api-subscription-key.<key>` (server echoes it back). For Platform 10, never ship the key to the
  browser: either proxy the socket through a Next.js route handler / tiny Node relay, or mint a short-lived
  key server-side. Treat the subprotocol trick as demo-only.
- Idle timeout: send `{"event":"ping"}` periodically (server replies `{"event":"pong"}`); close code `1008` = inactivity.

**Query parameters**

| Param | Default | Values / notes |
|---|---|---|
| `language_code` | — (**required**) | BCP-47 (`hi-IN`, `ta-IN`, …) or `auto` for adaptive detection |
| `model` | `saaras:v3-realtime` | only accepted value |
| `stream_type` | `balanced` | `fast` (lowest-latency partials, barge-in), `balanced`, `simulated` (finals only, no partials) |
| `mode` | `transcribe` | `transcribe` \| `translate` (final in English) \| `verbatim` \| `translit` \| `codemix` — affects **final** transcripts only; partials are always plain transcription |
| `endpointing` | `vad` | `vad` (server VAD emits speech_start/end) or `manual` (client sends `speech_start`/`speech_end`) |
| `encoding` | `linear16` | `linear16` \| `linear32` \| `mulaw` \| `alaw`, mono only |
| `sample_rate` | `16000` | `8000` or `16000` only — anything else closes with `4000` |
| `threshold` | `0.3` | VAD sensitivity 0.0–1.0 (vad mode) |
| `silence_duration_ms` | `500` | silence that ends a turn |
| `min_speech_duration_ms` | `250` | minimum speech to count as an utterance |
| `return_timestamps` | `false` | adds `start_s`/`end_s` to finals |
| `prompt` | none | terminology hint for finals — **put station and train names here** (e.g. "Indian railway stations: Yesvantpur, Surat, Patna, Howrah; train names: Gandhidham Express") |

Live-updatable without reconnect: `language_code`, `prompt`, `mode`, `stream_type`, `endpointing` (apply at next utterance boundary); `threshold`, `silence_duration_ms`, `min_speech_duration_ms` (immediate). Fixed for the connection: `encoding`, `sample_rate`, `return_timestamps`.

**Client → server messages**

```json
{"event": "audio_input", "audio": "<base64 PCM chunk>"}   // ~3200 bytes ≈ 100 ms at 16 kHz 16-bit mono; pace chunks in real time
{"event": "speech_start"}  {"event": "speech_end"}        // manual endpointing only
{"event": "flush"}  {"event": "end"}  {"event": "ping"}
```

**Server → client events**

```json
{"event": "session.begin", "session_id": "..."}
{"event": "transcript.partial", "text": "दिल्ली से पटना", "language": "hi-IN", "is_final": false}
{"event": "transcript.final", "text": "दिल्ली से पटना कल तीन लोग स्लीपर", "language": "hi-IN", "language_confidence": 0.95, "start_s": 0.0, "end_s": 2.5}
{"event": "vad.speech_start"}   {"event": "vad.speech_end"}
{"event": "config.updated"}     {"event": "pong"}
{"event": "error", "code": "...", "is_fatal": true, "message": "..."}
{"event": "session.end", "audio_duration_s": 2.5}        // billed metric — server-authoritative
```

Close codes: `1003` rate-limit / quota / bad key · `1008` inactivity · `1011` server error (retry with backoff) · `4000` invalid param / unsupported model / account not enabled.

**Languages**: `auto` plus the full 23-language set (§10) — en, hi, bn, kn, ml, mr, od, pa, ta, te, gu, ur, ne, kok, ks, sd, sa, sat, mni, brx, mai, doi, as.

**JavaScript SDK (`npm i sarvamai`)**

```ts
import { SarvamAIClient } from "sarvamai";

const client = new SarvamAIClient({ apiSubscriptionKey: process.env.SARVAM_API_KEY! });
const socket = await client.speechToTextRealtimeStreaming.connect({
  language_code: "auto",
  stream_type: "fast",
  mode: "codemix",                 // Hinglish-friendly finals
  prompt: "Indian railway stations and train names",
});
socket.on("open", () => {
  // for each 100 ms PCM16 mono 16 kHz chunk:
  socket.sendRealtimeAudioInput({ event: "audio_input", audio: chunk.toString("base64") });
});
socket.on("message", (m) => {
  if (m.event === "transcript.partial") renderLiveTranscript(m.text);
  if (m.event === "transcript.final") commitUtterance(m.text, m.language);
});
```

**Platform 10 usage notes**
- Browser capture: `getUserMedia` → `AudioWorklet` downsample to 16 kHz PCM16 mono → 100 ms chunks → base64 → relay. Do not send WebM/Opus to this endpoint (raw PCM only); WebM/Opus files are fine for the REST endpoint.
- Use `language_code=auto` for the first utterance and pin the detected `language` afterwards (cheaper, more stable); expose the language pill so the user can override.
- `mode=codemix` gives romanised Hinglish finals; `mode=transcribe` gives native script; `mode=translate` gives English finals for the planner LLM. Prefer native-script/codemix finals plus the LLM handling the language, so the user sees their own words echoed back.
- Billing is per second of `audio_duration_s` at the `saaras:v3-realtime` tier (numeric rates: see dashboard). Max session duration and concurrency limits are **not documented** on the page.

---

## 3. Text-to-Speech (Bulbul)

- **Endpoint**: `POST /text-to-speech`
- **Auth**: `api-subscription-key`
- **Content-Type**: `application/json`
- **Model**: `bulbul:v3` (latest/current). `bulbul:v2` is **rejected** by `validate_request` ("invalid for TTS", fix → use `bulbul:v3`).

### Request
| Field | Type | Required | Notes |
|---|---|---|---|
| `inputs` | list[str] | **yes** | Texts to synthesize (batch — multiple strings per call) |
| `target_language_code` | str | **yes** | One of the 11 TTS-supported codes (§6) |
| `speaker` | str | **yes** | Must be compatible with `model` — see §speakers. Default recommendation: `priya` |
| `model` | str | no (defaults to `bulbul:v3`) | |
| `speech_sample_rate` | int | no | `8000 \| 16000 \| 22050 \| 24000 \| 32000 \| 44100 \| 48000` |
| `pitch` | float | no | **-1.0 to 1.0**, default 0 |
| `pace` | float | no | **0.3 to 3.0**, default 1 |
| `loudness` | float | no | **0.1 to 3.0**, default 1 |
| `enable_preprocessing` | bool | no | normalizes numbers/dates/code-mixed text — turn this **on** for reading out PNRs, berth numbers, times, fares |

### Response
```json
{ "audios": ["<base64 WAV>", "..."], "request_id": "string" }
```
One base64 WAV string per input in `inputs`, same order. Output format is WAV (sample rate per `speech_sample_rate`).

### Limits / gotchas
- Max characters per call / per `inputs` element, and any chunking rule for long text: **not in MCP reference**. (Given IVR/product use, `enable_preprocessing` and batching multiple short strings in one `inputs` array is confirmed as the intended pattern.)
- Speaker/model pairing matters — always validate a `(speaker, model)` pair before shipping; the tool errors clearly when mismatched (`bulbul:v2` example above).
- `validate_request` confirmed a full realistic booking-confirmation payload (`pace:1, pitch:0, loudness:1, speech_sample_rate:22050, enable_preprocessing:true, speaker:"priya", model:"bulbul:v3"`) as fully schema-valid.

### Streaming TTS
Not covered by `sarvam_code_api_reference` (no streaming/websocket TTS endpoint entry). A runtime tool `sarvam_tools_tts_stream` exists in this MCP server, confirming Sarvam has a streaming TTS capability, but endpoint URL/protocol/chunk format for it: **not in MCP reference** (out of scope for the read-only code tools used here).

### Pronunciation dictionary (custom pronunciations for names/stations)
- **Endpoints**: `GET /text-to-speech/pronunciation-dictionary` (list), `POST` (create), plus `GET/PUT/DELETE /{id}` per the reference notes.
- Create request: `{ "entries": { "word": "pronunciation", ... } }`
- Response: `{ dictionary_count, dictionaries: [ids] }`
- Useful for correct TTS pronunciation of Indian station names (e.g. "Kharagpur", "Coimbatore") if `bulbul:v3` mispronounces them by default — not verified here, but the mechanism exists.

---

## 4. Translation (Mayura / sarvam-translate)

- **Endpoint**: `POST /translate`
- **Content-Type**: `application/json`
- **Models**: `mayura:v1` (11 languages, richer mode/script controls) or `sarvam-translate:v1` (22 languages, presumably fewer style knobs — MCP didn't detail its parameter differences beyond language count).

### Request
| Field | Type | Required | Notes |
|---|---|---|---|
| `input` | str | **yes** | |
| `source_language_code` | str | no | BCP-47 or `"auto"` for auto-detect |
| `target_language_code` | str | **yes** | BCP-47 |
| `model` | str | no | `mayura:v1` \| `sarvam-translate:v1` |
| `mode` | str | no | `formal \| modern-colloquial \| classic-colloquial \| code-mixed` — **Mayura only**. Recommended default: `modern-colloquial` |
| `output_script` | str | no | `roman \| fully-native \| spoken-form-in-native` — **Mayura only** |
| `numerals_format` | str | no | `international \| native` |
| `speaker_gender` | str | no | `Male \| Female` — for grammatically-gendered target languages |
| `enable_preprocessing` | bool | no | |

### Response
```json
{ "translated_text": "string", "source_language_code": "string", "request_id": "string" }
```

### Notes
- `validate_request` confirmed `{input, source_language_code: en-IN, target_language_code: ta-IN, model: mayura:v1, mode: formal}` as fully valid.
- For "translate UI strings to 10 Indian languages": call once per target language (no batch/multi-target array in the schema returned).
- Max input length / character cap for `/translate`: **not in MCP reference** (only `/text-lid` explicitly states a 1000-char cap).

---

## 5. Transliteration

- **Endpoint**: `POST /transliterate`
- **Content-Type**: `application/json`
- No `model` field in the schema returned (single built-in model).

### Request
| Field | Type | Required |
|---|---|---|
| `input` | str | yes |
| `source_language_code` | str | yes (schema implies, e.g. `en-IN`) |
| `target_language_code` | str | yes (e.g. `hi-IN` for Devanagari) |
| `numerals_format` | str | no |
| `spoken_form` | bool | no — renders a spoken-friendly form (useful upstream of TTS) |
| `spoken_form_numerals_language` | str | no |

### Response
```json
{ "transliterated_text": "string", "source_language_code": "string" }
```

### Notes
- `validate_request` confirmed `{input: "New Delhi", source_language_code: en-IN, target_language_code: hi-IN}` as fully valid — this is exactly the "station name EN → Devanagari" use case.
- Covers all 23 languages (§6) — same list as STT/Translate/LLM.
- `recommend_model`'s heuristic returned `"—"` (no specific model id) for transliteration, confirming there is no separate model selection here — just call the endpoint.

---

## 6. Language Identification (LID)

- **Endpoint**: `POST /text-lid`
- **Content-Type**: `application/json`
- Request: `{ "input": "string, max 1000 characters" }`
- Response: `{ "language_code": "one of 11 codes", "script_code": "one of 11 script codes" }`

### Supported languages (11 — smaller than the 23-language set used elsewhere)
`en-IN, hi-IN, bn-IN, gu-IN, kn-IN, ml-IN, mr-IN, od-IN, pa-IN, ta-IN, te-IN` — **note: no Urdu, Assamese, Nepali, etc., and script codes are `Latn, Deva, Beng, Gujr, Knda, Mlym, Orya, Guru, Taml, Telu`** (one per language, no separate Odia script code was distinct from the language list — matches 1:1).

### Gotchas
- `recommend_model`'s keyword heuristic **could not match** either phrasing I tried ("detect which Indian language the user typed in" / "identify the language of a piece of text...") — call `/text-lid` directly rather than relying on the recommender for this capability.
- Whether it correctly classifies **romanized/Hinglish text** (e.g. "aapka ticket book ho gaya hai") as `hi-IN` vs `en-IN`: `validate_request` only checks schema shape, not runtime behavior — it accepted the payload as valid but that says nothing about classification accuracy. **Actual romanized-text accuracy not in MCP reference** — test empirically with a real key before relying on it for chat-box language routing.

---

## 7. Sarvam LLM Chat Completions

- **Endpoint**: `POST /v1/chat/completions`
- **Content-Type**: `application/json`
- **Model**: `sarvam-105b` — the sole current model (`sarvam-30b` was deprecated by Sarvam). `validate_request` rejects any other model id, e.g. `sarvam-2b` → error, fix: `Valid: ['sarvam-105b']`.
- **OpenAI-compatible** response shape (`choices[0].message.content`, etc. — per reference `"response_oai_compatible": true`).

### Request
| Field | Type | Notes |
|---|---|---|
| `model` | str | `sarvam-105b` only |
| `messages` | list[{role, content}] | standard chat format |
| `temperature` | float | 0.0–2.0 |
| `top_p` | float | 0.0–1.0 |
| `max_tokens` | int | optional |
| `stream` | bool | optional — **confirmed valid** via `validate_request` with `stream:true` |
| `tools` / `tool_choice` | array / str | **not listed in the base `/v1/chat/completions` reference schema, but confirmed accepted** by `validate_request` with a full OpenAI-style function-calling payload (`tools:[{type:"function",...}], tool_choice:"auto"`) — no error was raised, so tool/function calling appears supported |
| `response_format` | `{"type":"json_object"}` | **also confirmed accepted** by `validate_request` (no schema error) — JSON mode appears supported |

> Caveat: `validate_request` only checks known-bad values (model id, speaker/model mismatch, etc.) against its schema — it did not raise errors for `tools`, `tool_choice`, or `response_format`, which is good evidence they're accepted fields, but this tool does not prove the *model actually honors* tool-calling/JSON-mode at inference time (that's a live-API behavior, out of scope for the read-only tools used). Treat "tool calling / JSON mode supported" as **schema-confirmed, runtime-unconfirmed**.

### Response
OpenAI-compatible; exact full schema (e.g. `usage` token counts, `finish_reason` values) beyond the `choices[0].message.content` shape used in the snippet: **not in MCP reference** in full detail.

### Languages
23 languages (same list as STT/Translate/Transliterate — §9). Good fit for a Hinglish/code-mixed planner: the model is explicitly marketed (per `recommend_model` rationale) as "flagship, best reasoning + tool use across Indic languages."

---

## 8. Text Analytics

- **Endpoint**: `POST /text-analytics`
- **Content-Type**: `multipart/form-data`
- Request fields:
  - `text` (str, form field)
  - `questions` (**JSON-stringified** list of `{id, text, type}` — `type` ∈ `boolean | enum | short answer | long answer | number`; `enum` also requires an `options` field)
- Response: `{ "answers": [...] }` (per-answer shape beyond a list: **not in MCP reference**)
- **Gotcha (confirmed by `validate_request`)**: omitting `type` on a question is a hard error — every question object **must** carry `id`, `text`, AND `type`. Tested payload with only `{id, text}` was rejected with `Missing required field 'type'`.

Use case fit for Platform 10: classify support-chat transcripts ("did the Tatkal booking fail?", "was payment successful?") without a full LLM call.

---

## 9. Vision / Document Extraction (brief, low priority)

- **Endpoint family**: `POST /doc-digitization/job/v1` (create job) → `/doc-digitization/job/v1/upload-files` (get upload URLs) → `PUT` file to presigned URL → `POST /doc-digitization/job/v1/{job_id}/start` → poll `GET /doc-digitization/job/v1/{job_id}/status`.
- **Model**: "Sarvam Vision" — 3B-parameter VLM.
- Request (job creation): `{ job_parameters: { language: "<BCP-47>", output_format: "md"|"html"|"json" }, callback?: { url, auth_token } }`
- Response (job creation): `{ job_id (UUID), storage_container_type, job_parameters, job_state: "Accepted" }`
- **Limits**: max **10 pages per document**; output delivered as a ZIP.
- Pricing: billed **per page**.
- 23 languages supported (same list as STT/Translate/LLM).
- Not otherwise detailed further — lowest priority per task scope.

---

## 10. Languages — full tables

### 23-language set (STT, STT-Translate, Translate, Transliterate, LLM, Vision — all identical lists)
| Code | Language | Script |
|---|---|---|
| en-IN | English (India) | Latin |
| hi-IN | Hindi | Devanagari |
| bn-IN | Bengali | Bengali |
| ta-IN | Tamil | Tamil |
| te-IN | Telugu | Telugu |
| gu-IN | Gujarati | Gujarati |
| kn-IN | Kannada | Kannada |
| ml-IN | Malayalam | Malayalam |
| mr-IN | Marathi | Devanagari |
| pa-IN | Punjabi | Gurmukhi |
| od-IN | Odia | Odia |
| as-IN | Assamese | Bengali |
| ur-IN | Urdu | Perso-Arabic |
| ne-IN | Nepali | Devanagari |
| kok-IN | Konkani | Devanagari |
| ks-IN | Kashmiri | Perso-Arabic |
| sd-IN | Sindhi | Perso-Arabic |
| sa-IN | Sanskrit | Devanagari |
| sat-IN | Santali | Ol Chiki |
| mni-IN | Manipuri | Meitei |
| brx-IN | Bodo | Devanagari |
| mai-IN | Maithili | Devanagari |
| doi-IN | Dogri | Devanagari |

### 11-language set (TTS and LID — identical, smaller lists)
`en-IN, hi-IN, bn-IN, ta-IN, te-IN, gu-IN, kn-IN, ml-IN, mr-IN, pa-IN, od-IN`
(scripts: Latin, Devanagari, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Devanagari, Gurmukhi, Odia respectively)

**Implication for Platform 10**: TTS (bulbul:v3) and LID cover only these 11 — so for the 5 target languages named in the brief (Hindi, Tamil, Bengali, Marathi, Telugu), **Marathi (mr-IN) is supported for TTS**, all 5 are covered for STT/Translate/Transliterate/LLM. All 5 are covered for TTS too (mr-IN is in the 11-list). Only languages *outside* this 11-set (e.g. Urdu, Nepali, Sanskrit) would need a fallback for spoken replies.

---

## 11. TTS Speakers (bulbul:v3 — 38 voices)

The `sarvam_code_speakers` tool returns id + a free-text tone hint only — **no per-speaker gender field and no per-speaker language-coverage field** were returned (both asked for in the task; not in MCP reference beyond what tone text implies). All 38 speakers are listed as compatible with `bulbul:v3`; the tool gives no indication that speaker support is language-restricted (i.e., appears every speaker works across all 11 TTS languages, but this is inferred, not explicitly stated — **not confirmed in MCP reference**).

| Speaker | Tone hint (as returned; blank = not provided) |
|---|---|
| aditya | professional male, news-anchor |
| ritu | calm female, professional |
| ashutosh | — |
| **priya** | warm friendly female (**default**), good for product / IVR |
| neha | warm female, conversational |
| rahul | professional male, conversational |
| pooja | warm female, friendly |
| rohan | — |
| simran | — |
| kavya | calm female, professional |
| amit | — |
| dev | — |
| ishita | — |
| shreya | calm female, news-anchor / narration |
| ratan | — |
| varun | — |
| manan | — |
| sumit | — |
| roopa | — |
| kabir | professional male, warm |
| aayan | — |
| shubh | — |
| advait | — |
| anand | mature male, professional |
| tanya | young energetic female |
| tarun | — |
| sunny | — |
| mani | — |
| gokul | mature male, narration |
| vijay | mature male, authoritative |
| shruti | — |
| suhani | young energetic female |
| mohit | — |
| kavitha | — |
| rehan | — |
| soham | — |
| rupali | — |
| niharika | young energetic female |

### Recommended speaker per Platform 10 target language
The tool does not scope speakers by language, so this is a **naming/tone-based suggestion**, not an MCP-confirmed per-language recommendation:
- **Hindi**: `priya` (default, warm/friendly — good for booking-confirmation IVR)
- **Tamil**: `priya` (recommender explicitly returned `priya` as default when asked to "read out a booking confirmation in Tamil")
- **Bengali / Telugu / Marathi**: no MCP-confirmed per-language pick — default to `priya` for consistency, or `kabir`/`anand` if a male voice is wanted. **Verify actual voice quality per language with a real API key before finalizing** — the reference tool doesn't say whether every voice is equally natural in every one of the 11 languages.

---

## 12. Pricing

High-level structure only — **exact per-unit rates depend on plan; always confirm at https://dashboard.sarvam.ai → Billing** (explicit disclaimer from the tool). New accounts get **₹1000 free credit**.

| Model | Billing unit |
|---|---|
| `saaras:v3` | per minute of audio (recommended STT tier) |
| `saaras:v3-realtime` | per minute of audio |
| `saaras:v2.5` | per minute of audio (legacy, deprecated soon) |
| `bulbul:v3` (TTS) | per character |
| `mayura:v1` (Translate) | per character |
| `sarvam-translate:v1` | per character |
| `sarvam-105b` (LLM) | per 1M tokens |
| `sarvam-vision` (doc extraction) | per page |

No numeric ₹/$ rates were returned by the pricing tool — only the billing unit/tier label. **Numeric rates: not in MCP reference.**

---

## 13. Code Snippets (verified live against api.sarvam.ai per the tool's own description)

### STT — TypeScript
```ts
// Transcribe Indic audio via Saaras v3.
import { readFileSync } from "node:fs";

const API_KEY = process.env.SARVAM_API_KEY;
const wav = readFileSync("input.wav");

const form = new FormData();
form.set("file", new Blob([wav], { type: "audio/wav" }), "input.wav");
form.set("model", "saaras:v3");
form.set("language_code", "hi-IN");
form.set("with_timestamps", "false");

const resp = await fetch("https://api.sarvam.ai/speech-to-text", {
  method: "POST",
  headers: { "api-subscription-key": API_KEY },
  body: form,
});
if (!resp.ok) throw new Error(`${resp.status}: ${await resp.text()}`);
const data = await resp.json();
console.log(data.transcript);
```

### STT — curl
```bash
curl -sS https://api.sarvam.ai/speech-to-text \
  -H "api-subscription-key: $SARVAM_API_KEY" \
  -F "file=@input.wav;type=audio/wav" \
  -F "model=saaras:v3" \
  -F "language_code=hi-IN" \
  -F "with_timestamps=false" \
  | jq .transcript
```

### TTS — TypeScript
```ts
// Generate Indic speech (bulbul:v3).
import { writeFileSync } from "node:fs";

const API_KEY = process.env.SARVAM_API_KEY;
const resp = await fetch("https://api.sarvam.ai/text-to-speech", {
  method: "POST",
  headers: {
    "api-subscription-key": API_KEY,
    "content-type": "application/json",
  },
  body: JSON.stringify({
    inputs: ["नमस्ते, आज मौसम कैसा है?"],
    target_language_code: "hi-IN",
    speaker: "priya",          // v3 voice
    model: "bulbul:v3",
    speech_sample_rate: 24000,
    enable_preprocessing: true,
  }),
});
if (!resp.ok) throw new Error(`${resp.status}: ${await resp.text()}`);
const data = await resp.json();
const wav = Buffer.from(data.audios[0], "base64");
writeFileSync("hello.wav", wav);
console.log(`wrote ${wav.length} bytes — request_id=${data.request_id}`);
```

### TTS — curl
```bash
curl -sS https://api.sarvam.ai/text-to-speech \
  -H "api-subscription-key: $SARVAM_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "inputs": ["नमस्ते, आज मौसम कैसा है?"],
    "target_language_code": "hi-IN",
    "speaker": "priya",
    "model": "bulbul:v3",
    "speech_sample_rate": 24000
  }' \
  | jq -r '.audios[0]' | base64 -d > hello.wav
```

### Translate — TypeScript
```ts
const API_KEY = process.env.SARVAM_API_KEY;
const resp = await fetch("https://api.sarvam.ai/translate", {
  method: "POST",
  headers: {
    "api-subscription-key": API_KEY,
    "content-type": "application/json",
  },
  body: JSON.stringify({
    input: "Hello, how are you doing today?",
    source_language_code: "en-IN",
    target_language_code: "hi-IN",
    model: "mayura:v1",
    mode: "modern-colloquial",
    numerals_format: "international",
  }),
});
if (!resp.ok) throw new Error(`${resp.status}: ${await resp.text()}`);
const data = await resp.json();
console.log(data.translated_text);
```

### LLM Chat — TypeScript
```ts
// Accepted model id: sarvam-105b (flagship, the sole current chat model).
const API_KEY = process.env.SARVAM_API_KEY;
const MODEL = "sarvam-105b";
const resp = await fetch("https://api.sarvam.ai/v1/chat/completions", {
  method: "POST",
  headers: {
    "api-subscription-key": API_KEY,
    "content-type": "application/json",
  },
  body: JSON.stringify({
    model: MODEL,
    messages: [
      { role: "system", content: "You are a concise Indic-language assistant." },
      { role: "user",   content: "Translate 'good morning' into Tamil and Marathi." },
    ],
    temperature: 0.3,
    max_tokens: 200,
  }),
});
const data = await resp.json();
console.log(data.choices[0].message.content);
```
For **streaming**, add `stream: true` to the body (schema-confirmed valid by `validate_request`) and consume the response as an SSE stream in the standard OpenAI-compatible way — exact SSE framing details were not returned by the reference tool, but OpenAI-compatibility (`"response_oai_compatible": true`) implies standard `data: {...}\n\n` chunks terminated by `data: [DONE]`. **Treat this SSE-framing detail as inferred from OpenAI-compatibility, not explicitly confirmed by MCP.**

### LLM Chat — curl
```bash
curl -sS https://api.sarvam.ai/v1/chat/completions \
  -H "api-subscription-key: $SARVAM_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "model": "sarvam-105b",
    "messages": [
      {"role": "user", "content": "Translate good morning to Tamil"}
    ],
    "max_tokens": 100
  }' | jq -r '.choices[0].message.content'
```

### Transliteration / Language-ID / Text-Analytics
No dedicated snippets exist in `sarvam_code_snippet` (its `api` enum only covers `stt | tts | translate | llm`). Build these calls directly from the request schemas in §5, §6, §8 — they're simple JSON/multipart POSTs matching the same `fetch`/`curl` pattern as Translate above, just against `/transliterate`, `/text-lid`, `/text-analytics` with the auth header `api-subscription-key`.

### Streaming TTS / Streaming STT
**Not in MCP reference.** `sarvam_code_snippet`'s `api` enum has no `tts_stream` or `stt_stream`/`realtime` option, and `sarvam_code_api_reference`'s `endpoint` enum has no streaming/websocket entries. (Runtime tools `sarvam_tools_tts_stream` and `sarvam_tools_voice` exist in this MCP server and imply the capability exists server-side, but per task constraints those tools were not called, and the read-only reference tools expose no schema for them.)

---

## 14. `validate_request` results log (schema corrections found)

| Endpoint | Sample body issue | Fix given |
|---|---|---|
| `/text-to-speech` | `model: "bulbul:v2"` | invalid for TTS → use `bulbul:v3` |
| `/speech-to-text` | `model: "saarika:v2"` | invalid for STT → use `saaras:v3` (note: "saarika" was a plausible-sounding but wrong guess — the real STT model family is **Saaras**, not "Saarika") |
| `/speech-to-text` | `file` omitted | warning only — reminder that `file` is a required multipart field passed separately from the JSON-ish body |
| `/speech-to-text-translate` | `model: "saaras:v2.5"` | valid (schema still accepts it despite deprecation notice) |
| `/translate` | full valid payload | no issues |
| `/transliterate` | full valid payload | no issues |
| `/text-lid` | full valid payload (romanized Hindi text) | no issues (schema-only check, not accuracy) |
| `/text-analytics` | question missing `type` | error — every question needs `id`, `text`, `type` |
| `/v1/chat/completions` | `model: "sarvam-2b"` | invalid → only `sarvam-105b` is valid |
| `/v1/chat/completions` | `tools`, `tool_choice`, `stream:true` with valid model | no issues — confirms tool-calling + streaming fields are schema-accepted |
| `/v1/chat/completions` | `response_format: {"type":"json_object"}` with valid model | no issues — confirms JSON-mode field is schema-accepted |

**Key correction to remember**: there is no `saarika` model — the STT model family is spelled **Saaras** (`saaras:v3`). Do not confuse the two names when writing code.

---

## 15. Gotchas & Limits — checklist

- [ ] Auth header is **`api-subscription-key`**, not `Authorization: Bearer ...`.
- [ ] STT model is **`saaras:v3`** — not "saarika" (validate_request explicitly rejected that guess).
- [ ] TTS model is **`bulbul:v3`** — `bulbul:v2` is rejected outright.
- [ ] LLM model is **`sarvam-105b`** only — `sarvam-30b`/`sarvam-2b` are invalid/deprecated.
- [ ] `/speech-to-text-translate` is **deprecated**; use `/speech-to-text` with `mode=translate` on `saaras:v3` instead.
- [ ] Sync STT (`/speech-to-text`) is for **short audio (~30s)**; use the async job flow (`/speech-to-text/job/init`) for longer recordings.
- [ ] Raw PCM audio for STT **must be 16kHz** and requires `input_audio_codec` set explicitly.
- [ ] TTS coverage is only **11 languages** (vs 23 for STT/Translate/Transliterate/LLM) — but all 5 of Platform 10's target languages (Hindi, Tamil, Bengali, Telugu, Marathi) are inside that 11-set, so TTS is fully usable for the stated scope.
- [ ] LID (`/text-lid`) is also only **11 languages**, capped at **1000 characters** input.
- [ ] TTS `pace` range is **0.3–3.0**, `pitch` is **-1.0 to 1.0**, `loudness` is **0.1–3.0** — clamp user-facing controls to these.
- [ ] Turn on `enable_preprocessing: true` for TTS when reading PNRs/berth numbers/fares/dates aloud (normalizes numerals).
- [ ] **Discrepancy to be aware of**: the `/translate` endpoint reference states `mayura:v1` covers **11 languages** and `sarvam-translate:v1` covers **22 languages**, but `sarvam_code_languages(api="translate")` returns the full **23-language** table without breaking it down per model. `mayura:v1` also has extra style/script controls (`mode`, `output_script`) not mentioned for `sarvam-translate:v1`. Practical rule: default to `mayura:v1` for the 5 target languages (all within its 11) and for anything needing `mode`/`output_script` control; fall back to `sarvam-translate:v1` only for a target language outside Mayura's set. Which exact languages fall in Mayura's 11 vs the full 23: **not broken out in MCP reference** — verify per-language before shipping.
- [ ] `/text-analytics` questions **must** include `id`, `text`, AND `type` (a bare `{id, text}` is rejected) — `type` ∈ `boolean | enum | short answer | long answer | number`, and `enum` also needs `options`.
- [ ] `/v1/chat/completions` schema accepts `tools`, `tool_choice`, `stream`, and `response_format:{"type":"json_object"}` — but this is a **schema-only** confirmation (via `validate_request`), not a runtime-behavior confirmation; verify actual tool-calling/JSON-mode fidelity with a real key before depending on it for the planner agent.
- [ ] **Streaming STT** is now documented in §2c (from Sarvam's live docs, not the MCP): raw PCM16 mono at 8/16 kHz only, `language_code` required (`auto` allowed), partials via `transcript.partial`, finals via `transcript.final`, keep-alive `ping`. Max session length and concurrency are not published — test before the demo.
- [ ] **Scope decision (2026-09-03): Platform 10 uses speech-to-text only — no spoken replies.** §3 (TTS) and the streaming-TTS websocket are kept for reference but are out of scope; do not budget time or credits for them.
- [ ] Numeric pricing (₹/unit) was **not returned** — only billing units (per-minute / per-character / per-1M-tokens / per-page). Check https://dashboard.sarvam.ai → Billing for actual rates before estimating hackathon/production cost.
- [ ] Speaker list (38 voices for `bulbul:v3`) has **no per-speaker language-coverage or gender field** in the MCP tool's output — most tone hints are blank strings; gender is only inferable from the ~14 speakers whose tone hint happens to mention "male"/"female". Confirm speaker-language fit empirically.
- [ ] `recommend_model`'s heuristic matcher **failed to match** "detect language" and "summarize + Q&A over a transcript" phrasings even though `/text-lid` and `/text-analytics` endpoints exist and are documented — don't rely on the recommender tool as a completeness check; always cross-reference the `endpoint` enum in `sarvam_code_api_reference` directly.
- [ ] Diarization: response field `diarized_transcript` exists on `/speech-to-text`, but no matching **request** flag to enable it was found on that endpoint (only the deprecated `/speech-to-text-translate` exposed a `with_diarization` boolean). How to actually request diarized output on the current endpoint: **not in MCP reference**.
