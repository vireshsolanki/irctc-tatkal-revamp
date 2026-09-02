import { describe, expect, it, vi } from "vitest";
import { handleTranscribe } from "./route";

describe("stt/transcribe route", () => {
  it("transcribes audio successfully with stubbed fetch", async () => {
    const stubFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      void url;
      void init;
      return new Response(
        JSON.stringify({
          transcript: "दिल्ली से पटना",
          language_code: "hi-IN",
          language_probability: 0.98,
        }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      );
    });

    const formData = new FormData();
    const blob = new Blob(["fake-audio-bytes"], { type: "audio/webm" });
    formData.append("audio", blob, "test.webm");
    formData.append("language", "hi");

    const req = new Request("http://localhost/api/stt/transcribe", {
      method: "POST",
      body: formData,
    });

    const res = await handleTranscribe(req, {
      fetch: stubFetch as unknown as typeof fetch,
      env: { SARVAM_API_KEY: "dummy-test-key" },
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.transcript).toBe("दिल्ली से पटना");
    expect(data.languageCode).toBe("hi-IN");
    expect(data.confidence).toBe(0.98);

    expect(stubFetch).toHaveBeenCalled();
    const calledUrl = String(stubFetch.mock.calls[0]?.[0]);
    expect(calledUrl.startsWith("https://api.sarvam.ai")).toBe(true);

    const init = stubFetch.mock.calls[0]?.[1];
    const headers = new Headers(init?.headers);
    expect(headers.has("api-subscription-key")).toBe(true);
  });

  it("returns 503 when STT_DISABLED=1", async () => {
    const stubFetch = vi.fn();
    const formData = new FormData();
    const blob = new Blob(["fake-audio-bytes"], { type: "audio/webm" });
    formData.append("audio", blob, "test.webm");

    const req = new Request("http://localhost/api/stt/transcribe", {
      method: "POST",
      body: formData,
    });

    const res = await handleTranscribe(req, {
      fetch: stubFetch as unknown as typeof fetch,
      env: { STT_DISABLED: "1", SARVAM_API_KEY: "dummy-key" },
    });

    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.message).toBe("Voice is unavailable right now.");
    expect(data.recovery).toBe("Type your trip instead.");
    expect(stubFetch).not.toHaveBeenCalled();
  });

  it("returns 400 when audio is missing", async () => {
    const stubFetch = vi.fn();
    const formData = new FormData();
    formData.append("language", "en");

    const req = new Request("http://localhost/api/stt/transcribe", {
      method: "POST",
      body: formData,
    });

    const res = await handleTranscribe(req, {
      fetch: stubFetch as unknown as typeof fetch,
      env: { SARVAM_API_KEY: "dummy-key" },
    });

    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.message).toBe("Audio recording is required.");
    expect(stubFetch).not.toHaveBeenCalled();
  });
});
