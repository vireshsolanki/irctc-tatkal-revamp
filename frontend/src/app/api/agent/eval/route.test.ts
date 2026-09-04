import { describe, expect, it } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { handleEval } from "./route";

const USAGE = {
  inputTokens: { total: 20, noCache: 20, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 30, text: 30, reasoning: undefined },
};

function evalRequest(body: unknown): Request {
  return new Request("http://localhost/api/agent/eval", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function extractionModel(json: unknown): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: JSON.stringify(json) }],
      finishReason: { unified: "stop", raw: undefined },
      usage: USAGE,
      warnings: [],
    }),
  });
}

function stationsFetch(map: Record<string, Array<{ code: string; name: string; city?: string }>>): typeof fetch {
  const impl = async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    const q = new URL(url).searchParams.get("q")?.toLowerCase() ?? "";
    const hits = map[q] ?? [];
    return new Response(JSON.stringify({ stations: hits }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return impl as unknown as typeof fetch;
}

describe("POST /api/agent/eval", () => {
  it("returns 503 when disabled and outside mock mode without a key", async () => {
    const res = await handleEval(evalRequest({ input: "hi", language: "en" }), {
      env: { AGENT_DISABLED: "1" },
    });
    expect(res.status).toBe(503);
  });

  it("returns needs_slot with a matching questionKey-shaped result when the origin is missing", async () => {
    const model = extractionModel({
      from: null,
      to: "Patna",
      classCode: "SL",
      passengers: null,
      quota: null,
      dateText: null,
      departAfter: null,
      departBefore: null,
      avoidSpecial: null,
      language: "en",
    });
    const fetchImpl = stationsFetch({
      patna: [{ code: "PNBE", name: "Patna Junction", city: "Patna" }],
    });

    const res = await handleEval(
      evalRequest({ input: "Need a ticket to Patna in sleeper tomorrow", language: "en", now: "2026-09-03T21:00:00+05:30" }),
      { env: { SARVAM_API_KEY: "test-key" }, model, fetchImpl },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("needs_slot");
    expect(body.slots.missing).toEqual(["from"]);
    expect(body.toolCalls).toEqual([]);
    expect(body.replyScript).toBe("latin");
  });
});
