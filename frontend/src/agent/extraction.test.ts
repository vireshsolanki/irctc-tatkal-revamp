import { describe, expect, it } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { extractSlots, emptyExtraction } from "./extraction";

const USAGE = {
  inputTokens: { total: 20, noCache: 20, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 30, text: 30, reasoning: undefined },
};

function modelReturning(json: unknown): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: JSON.stringify(json) }],
      finishReason: { unified: "stop", raw: undefined },
      usage: USAGE,
      warnings: [],
    }),
  });
}

describe("extractSlots", () => {
  it("returns the parsed structured object from a fixed model reply", async () => {
    const model = modelReturning({
      from: "Ahmedabad",
      to: "Mumbai",
      classCode: "3A",
      passengers: 2,
      quota: null,
      dateText: "agle somvar",
      departAfter: null,
      departBefore: null,
      avoidSpecial: null,
      language: "hi",
    });

    const result = await extractSlots({ model, text: "agle somvar Ahmedabad se Mumbai 3AC 2 log", language: "hi" });

    expect(result).toEqual({
      from: "Ahmedabad",
      to: "Mumbai",
      classCode: "3A",
      passengers: 2,
      quota: null,
      dateText: "agle somvar",
      departAfter: null,
      departBefore: null,
      avoidSpecial: null,
      language: "hi",
    });
  });

  it("sends system+prompt (not messages) and honours maxOutputTokens/reasoning effort", async () => {
    const model = modelReturning({
      from: null,
      to: "Mumbai",
      classCode: null,
      passengers: null,
      quota: null,
      dateText: null,
      departAfter: null,
      departBefore: null,
      avoidSpecial: null,
      language: "hi",
    });

    await extractSlots({ model, text: "Mumbai jaana hai", language: "hi" });

    expect(model.doGenerateCalls).toHaveLength(1);
    const call = model.doGenerateCalls[0];
    // Not MODEL_LIMITS.extraction.maxOutputTokens (1024): a live-key check
    // (P1c, 2026-09-04) found reasoning tokens can exhaust that budget before
    // the structured JSON completes (AI_NoOutputGeneratedError, degrading
    // silently to an all-null extraction) — see the comment in extraction.ts.
    expect(call.maxOutputTokens).toBe(3000);
    expect(call.providerOptions?.sarvam).toEqual({ reasoningEffort: "low" });
    // A response-format schema was sent (Output.object) rather than plain text.
    expect(call.responseFormat?.type).toBe("json");
  });

  it("never throws and returns an all-null Extraction when the model call fails", async () => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw new Error("upstream exploded");
      },
    });

    const result = await extractSlots({ model, text: "Delhi se Patna", language: "en" });
    expect(result).toEqual(emptyExtraction());
  });

  it("returns an all-null Extraction when the model reply is not valid JSON for the schema", async () => {
    const model = modelReturning({ garbage: true });
    const result = await extractSlots({ model, text: "Delhi se Patna", language: "en" });
    expect(result).toEqual(emptyExtraction());
  });

  it("skips the model call entirely for empty text", async () => {
    const model = modelReturning({});
    const result = await extractSlots({ model, text: "   ", language: "en" });
    expect(result).toEqual(emptyExtraction());
    expect(model.doGenerateCalls).toHaveLength(0);
  });
});
