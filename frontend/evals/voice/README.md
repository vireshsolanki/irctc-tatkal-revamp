# Voice Evaluation Audio Clips Guide

This directory holds the 9 benchmark speech clips used to evaluate the Platform 10 Speech-to-Text (`POST /api/stt/transcribe`) pipeline and end-to-end voice planning flows.

---

## 1. Recording Specifications

Every audio clip must adhere to the following audio parameters:

| Parameter | Value | Details |
|---|---|---|
| **Format** | WAV (`audio/wav`) | Linear PCM (uncompressed) |
| **Sample Rate** | 16,000 Hz (16 kHz) | Matches Sarvam `saaras:v3` model native input |
| **Bit Depth** | 16-bit signed integer | Standard PCM |
| **Channels** | 1 (Mono) | Single audio channel |
| **Duration** | 5 – 10 seconds | Realistic conversational turn length |
| **Pace** | Normal conversational | Real human speech, natural pauses, no exaggerated enunciation |
| **Acoustic Environment** | Quiet indoor room | Low ambient noise, SNR > 20 dB, no background music |

---

## 2. The 9 Required Audio Clips

All 9 sentences are taken verbatim from the golden evaluation suite (`frontend/evals/golden/*.json`).

### 2.1 English (3 clips)

| Filename | Golden ID | Category | Exact Sentence to Read |
|---|---|---|---|
| `en-01.wav` | `en-01` | Clear Request (Sleeper) | `"Need one sleeper ticket from New Delhi to Patna tomorrow"` |
| `en-05.wav` | `en-05` | Missing Origin | `"Need a ticket to Patna in sleeper tomorrow"` |
| `en-13.wav` | `en-13` | Other Day (Next Monday) | `"New Delhi to Patna next Monday in sleeper"` |

### 2.2 Hindi (3 clips)

| Filename | Golden ID | Category | Exact Sentence to Read | Notes / Script |
|---|---|---|---|---|
| `hi-01.wav` | `hi-01` | Clear Request (Sleeper) | `"नई दिल्ली से पटना कल स्लीपर में एक टिकट चाहिए"` | Devanagari Hindi; speak naturally with standard North Indian pronunciation |
| `hi-06.wav` | `hi-06` | Missing Origin (3A) | `"Mumbai jana hai kal 3 tier AC mein"` | Romanised / conversational Hinglish; "3 tier AC" spoken as "three tier AC" |
| `hi-13.wav` | `hi-13` | Other Day (Agle Somvar) | `"agle somvar Delhi se Patna sleeper mein"` | Conversational Hindi; relative date "agle somvar" |

### 2.3 Gujarati (3 clips)

| Filename | Golden ID | Category | Exact Sentence to Read | Notes / Script |
|---|---|---|---|---|
| `gu-01.wav` | `gu-01` | Clear Request (Sleeper) | `"અમદાવાદથી મુંબઈ સેન્ટ્રલ કાલ માટે સ્લીપરમાં એક ટિકિટ જોઈએ છે"` | Standard Gujarati script; clear Gujarati pronunciation |
| `gu-06.wav` | `gu-06` | Missing Origin (3A) | `"Patna mate kale 3 tier AC ma ticket joiye che"` | Conversational / Romanised Gujarati; common everyday phrasing |
| `gu-13.wav` | `gu-13` | Other Day (Aavta Somvare) | `"aavta somvare Ahmedabad thi Mumbai sleeper ma"` | Conversational Gujarati; relative date "aavta somvare" |

---

## 3. How to Record

### Using FFmpeg (Command Line)

To record directly from microphone (Windows / macOS / Linux):

```bash
# Windows (DirectShow audio capture):
ffmpeg -f dshow -i audio="Microphone Array (Realtek High Definition Audio)" -ar 16000 -ac 1 -c:a pcm_s16le hi-01.wav

# Linux (ALSA / PulseAudio):
ffmpeg -f alsa -i default -ar 16000 -ac 1 -c:a pcm_s16le hi-01.wav

# macOS (AVFoundation):
ffmpeg -f avfoundation -i ":0" -ar 16000 -ac 1 -c:a pcm_s16le hi-01.wav
```

### Converting Existing Recordings

If recorded via mobile phone or voice memo app (e.g. M4A / AAC / MP3 / WebM):

```bash
ffmpeg -i raw_recording.m4a -ar 16000 -ac 1 -c:a pcm_s16le en-01.wav
```

### Verifying File Properties

Verify the audio format meets requirements:

```bash
ffprobe -hide_banner -i hi-01.wav
# Expected stream info:
# Audio: pcm_s16le ([1][0][0][0] / 0x0001), 16000 Hz, mono, s16, 256 kb/s
```

---

## 4. End-to-End Verification against Planner API

Submit each recorded audio file to the transcription endpoint to test accuracy:

```bash
curl -X POST http://localhost:3000/api/stt/transcribe \
  -F "audio=@frontend/evals/voice/hi-01.wav;type=audio/wav" \
  -F "language=hi"
```

Expected response format:
```json
{
  "transcript": "नई दिल्ली से पटना कल स्लीपर में एक टिकट चाहिए",
  "languageCode": "hi-IN",
  "confidence": 0.94
}
```
