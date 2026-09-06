import { clientIp, envelope, getSttLimiter } from "@/agent/runtime";

export const runtime = "nodejs";

export interface TranscribeDeps {
  fetch?: typeof globalThis.fetch;
  env?: Record<string, string | undefined>;
}

function toSarvamLanguageCode(lang: unknown): string {
  if (lang === "en" || lang === "en-IN") return "en-IN";
  if (lang === "hi" || lang === "hi-IN") return "hi-IN";
  if (lang === "gu" || lang === "gu-IN") return "gu-IN";
  return "unknown";
}

export async function handleTranscribe(
  request: Request,
  deps: TranscribeDeps = {},
): Promise<Response> {
  const fetchImpl = deps.fetch ?? globalThis.fetch;
  const env = deps.env ?? process.env;

  const apiKey = env.SARVAM_API_KEY;
  if (env.STT_DISABLED === "1" || !apiKey) {
    return envelope(503, "Voice is unavailable right now.", "Type your trip instead.");
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return envelope(400, "Audio recording is required.", "Record your voice and try again.");
  }

  const audio = formData.get("audio");
  if (!audio || typeof audio === "string" || !(audio instanceof Blob) || audio.size === 0) {
    return envelope(400, "Audio recording is required.", "Record your voice and try again.");
  }

  if (audio.size > 4 * 1024 * 1024) {
    return envelope(413, "Audio file is too large.", "Keep recordings under 30 seconds.");
  }

  const ip = clientIp(request);
  const limiter = getSttLimiter().allow(ip);
  if (!limiter.allowed) {
    return envelope(
      429,
      "Too many requests.",
      "Please wait before speaking again.",
      limiter.retryAfterSec,
    );
  }

  const upstreamForm = new FormData();
  const filename = audio instanceof File && audio.name ? audio.name : "audio.webm";
  // Sarvam rejects browser MediaRecorder types (audio/webm;codecs=opus) by content type but
  // accepts application/octet-stream, so re-wrap the bytes with a neutral type.
  const upstreamAudio = new Blob([await audio.arrayBuffer()], { type: "application/octet-stream" });
  upstreamForm.append("file", upstreamAudio, filename);
  upstreamForm.append("model", "saaras:v3");
  upstreamForm.append("language_code", toSarvamLanguageCode(formData.get("language")));
  upstreamForm.append("mode", "transcribe");

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetchImpl("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
      },
      body: upstreamForm,
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    console.error("[stt] upstream fetch failed", error instanceof Error ? error.message : error);
    return envelope(502, "Voice could not be transcribed.", "Try again or type your trip.");
  }

  if (!upstreamResponse.ok) {
    const detail = await upstreamResponse.text().catch(() => "");
    console.error(`[stt] upstream ${upstreamResponse.status} for ${filename} (${audio.type || "unknown type"}, ${audio.size} bytes): ${detail.slice(0, 300)}`);
    return envelope(502, "Voice could not be transcribed.", "Try again or type your trip.");
  }

  let data: {
    transcript?: string;
    language_code?: string;
    language_probability?: number;
    confidence?: number;
  };
  try {
    data = await upstreamResponse.json();
  } catch {
    return envelope(502, "Voice could not be transcribed.", "Try again or type your trip.");
  }

  const transcript = typeof data.transcript === "string" ? data.transcript : "";
  const languageCode = typeof data.language_code === "string" ? data.language_code : "unknown";
  const confidence =
    typeof data.language_probability === "number"
      ? data.language_probability
      : typeof data.confidence === "number"
        ? data.confidence
        : 1;

  return Response.json({
    transcript,
    languageCode,
    confidence,
  });
}

export const POST = (req: Request) => handleTranscribe(req);
