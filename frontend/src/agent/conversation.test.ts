import { describe, expect, it } from "vitest";
import { createUIMessageStream, readUIMessageStream } from "ai";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { converse, splitSentences, splitStreamSentences } from "./conversation";
import type { SessionRecord } from "./session-store";
import { isTextPart, type PlannerUIMessage } from "./stream-parts";

const NOW = Date.parse("2026-09-03T10:00:00+05:30");

const USAGE = {
  inputTokens: { total: 20, noCache: 20, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 30, text: 30, reasoning: undefined },
};

function fakeSession(): SessionRecord {
  return {
    id: "s1",
    language: "en",
    createdAt: NOW,
    turns: [],
  };
}

function userMsg(text: string): PlannerUIMessage {
  return {
    id: "u1",
    role: "user",
    parts: [{ type: "text", text, state: "done" }],
  };
}

describe("conversation - converse", () => {
  it("streams sanitised sentences, dropping unknown 5-digit train numbers and keeping known ones", async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "t1" },
            {
              type: "text-delta",
              id: "t1",
              delta: "Train 12310 departs at 16:55. Avoid train 99999 as it is not running tomorrow.",
            },
            { type: "text-end", id: "t1" },
            { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: USAGE },
          ],
        }),
      }),
    });

    let result: Awaited<ReturnType<typeof converse>> | undefined;
    const stream = createUIMessageStream<PlannerUIMessage>({
      execute: async ({ writer }) => {
        result = await converse({
          model,
          language: "en",
          now: NOW,
          session: fakeSession(),
          messages: [userMsg("Which train should I take?")],
          writer,
          textId: "turn-text-1",
          allowedTrainNumbers: new Set(["12310"]),
        });
      },
    });

    let finalMessage: PlannerUIMessage | undefined;
    for await (const message of readUIMessageStream<PlannerUIMessage>({ stream })) {
      finalMessage = message;
    }

    expect(result).toBeDefined();
    expect(result?.toolCall).toBeUndefined();
    expect(result?.text).toContain("12310");
    expect(result?.text).not.toContain("99999");

    const textParts = finalMessage?.parts.filter(isTextPart) ?? [];
    expect(textParts.length).toBeGreaterThan(0);
    const combinedText = textParts.map((p) => p.text).join("");
    expect(combinedText).toContain("12310");
    expect(combinedText).not.toContain("99999");
  });

  it("returns parsed PlanRequest when model makes a tool call", async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start", warnings: [] },
            {
              type: "tool-call",
              toolCallId: "call-1",
              toolName: "plan_trains",
              input: JSON.stringify({
                from: "Delhi",
                to: "Patna",
                classCode: "SL",
                maxDelayMin: 60,
              }),
            },
            { type: "finish", finishReason: { unified: "tool-calls", raw: undefined }, usage: USAGE },
          ],
        }),
      }),
    });

    let result: Awaited<ReturnType<typeof converse>> | undefined;
    const stream = createUIMessageStream<PlannerUIMessage>({
      execute: async ({ writer }) => {
        result = await converse({
          model,
          language: "en",
          now: NOW,
          session: fakeSession(),
          messages: [userMsg("Delhi to Patna tomorrow in sleeper under 1hr delay")],
          writer,
          textId: "turn-text-2",
          allowedTrainNumbers: new Set(),
        });
      },
    });

    for await (const item of readUIMessageStream<PlannerUIMessage>({ stream })) {
      void item;
    }

    expect(result).toBeDefined();
    expect(result?.toolCall).toBeDefined();
    expect(result?.toolCall?.from).toBe("Delhi");
    expect(result?.toolCall?.to).toBe("Patna");
    expect(result?.toolCall?.classCode).toBe("SL");
    expect(result?.toolCall?.maxDelayMin).toBe(60);
  });

  it("returns empty text and no toolCall when model produces empty output", async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start", warnings: [] },
            { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: USAGE },
          ],
        }),
      }),
    });

    let result: Awaited<ReturnType<typeof converse>> | undefined;
    const stream = createUIMessageStream<PlannerUIMessage>({
      execute: async ({ writer }) => {
        result = await converse({
          model,
          language: "en",
          now: NOW,
          session: fakeSession(),
          messages: [userMsg("Hello")],
          writer,
          textId: "turn-text-3",
          allowedTrainNumbers: new Set(),
        });
      },
    });

    for await (const item of readUIMessageStream<PlannerUIMessage>({ stream })) {
      void item;
    }

    expect(result).toBeDefined();
    expect(result?.text).toBe("");
    expect(result?.toolCall).toBeUndefined();
    expect(result?.failed).toBeFalsy();
  });

  it("streams text with decimals like '85.3% on time. Next sentence.' without splitting the decimal", async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "t1" },
            {
              type: "text-delta",
              id: "t1",
              delta: "85.3% on time. Next sentence.",
            },
            { type: "text-end", id: "t1" },
            { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: USAGE },
          ],
        }),
      }),
    });

    let result: Awaited<ReturnType<typeof converse>> | undefined;
    const stream = createUIMessageStream<PlannerUIMessage>({
      execute: async ({ writer }) => {
        result = await converse({
          model,
          language: "en",
          now: NOW,
          session: fakeSession(),
          messages: [userMsg("What is the on time percentage?")],
          writer,
          textId: "turn-text-decimal",
          allowedTrainNumbers: new Set(),
        });
      },
    });

    let finalMessage: PlannerUIMessage | undefined;
    for await (const message of readUIMessageStream<PlannerUIMessage>({ stream })) {
      finalMessage = message;
    }

    expect(result).toBeDefined();
    expect(result?.text).toBe("85.3% on time. Next sentence.");
    expect(result?.text).not.toContain("85. 3%");

    const textParts = finalMessage?.parts.filter(isTextPart) ?? [];
    const combinedText = textParts.map((p) => p.text).join("");
    expect(combinedText).toContain("85.3% on time.");
    expect(combinedText).not.toContain("85. 3%");
  });

  it("raises reasoning effort to medium for Devanagari/Gujarati input, keeps low for Latin input", async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start", warnings: [] },
            { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: USAGE },
          ],
        }),
      }),
    });

    async function runConverse(text: string, language: "en" | "hi"): Promise<void> {
      const stream = createUIMessageStream<PlannerUIMessage>({
        execute: async ({ writer }) => {
          await converse({
            model,
            language,
            now: NOW,
            session: fakeSession(),
            messages: [userMsg(text)],
            writer,
            textId: "turn-text-script",
            allowedTrainNumbers: new Set(),
          });
        },
      });
      for await (const item of readUIMessageStream<PlannerUIMessage>({ stream })) {
        void item;
      }
    }

    await runConverse("नई दिल्ली से हावड़ा कल थ्री एसी में टिकट चाहिए", "hi");
    await runConverse("Delhi to Patna tomorrow in sleeper", "en");

    expect(model.doStreamCalls).toHaveLength(2);
    const [devanagariCall, latinCall] = model.doStreamCalls;
    expect(devanagariCall.providerOptions?.sarvam?.reasoningEffort).toBe("medium");
    expect(latinCall.providerOptions?.sarvam?.reasoningEffort).toBe("low");
  });
});

describe("splitSentences", () => {
  it("splits '85.3% on time. Next sentence.' into two sentences with first intact", () => {
    const sentences = splitSentences("85.3% on time. Next sentence.");
    expect(sentences).toEqual(["85.3% on time.", "Next sentence."]);
  });

  it("splitStreamSentences splits buffer and holds trailing incomplete decimal", () => {
    const stream1 = splitStreamSentences("Train 85.");
    expect(stream1.sentences).toEqual([]);
    expect(stream1.remainder).toBe("Train 85.");

    const stream2 = splitStreamSentences("Train 85.3% on time. Next sentence");
    expect(stream2.sentences).toEqual(["Train 85.3% on time."]);
    expect(stream2.remainder).toBe(" Next sentence");
  });
});
