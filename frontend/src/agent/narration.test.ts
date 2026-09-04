import { describe, expect, it } from "vitest";
import { createUIMessageStream, readUIMessageStream, simulateReadableStream, type UIMessageStreamWriterWithOutcome } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { t } from "@/i18n";
import { narrateProposal, sanitizeNarration } from "./narration";
import { journeyDate } from "./journey-date";
import { DISCLAIMER, type PlanProposal, type TrainResult } from "./schemas";
import { isTextPart, type PlannerUIMessage } from "./stream-parts";

const NOW = Date.parse("2026-09-03T10:00:00+05:30");
const JOURNEY_DATE = journeyDate(NOW); // "2026-09-04"

const USAGE = {
  inputTokens: { total: 20, noCache: 20, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 30, text: 30, reasoning: undefined },
};

const trainA: TrainResult = {
  resultId: "r-12902",
  trainNumber: "12902",
  name: "Gujarat Mail",
  from: "Ahmedabad Junction",
  to: "Mumbai Central",
  fromCode: "ADI",
  toCode: "BCT",
  date: JOURNEY_DATE,
  departure: "22:00",
  arrival: "06:45",
  durationMin: 525,
  category: "superfast",
  isSpecial: false,
  plannedCount: 48,
  seats: 70,
  classes: [{ code: "SL", label: "Sleeper", fare: 254, tatkalCharge: 100, availability: { state: "AVL", value: "AVL 12", confirmChance: 92 } }],
  reliability: { avgDelayMin: 18, onTimePct: 84 },
};

const foundProposal: PlanProposal = {
  status: "found",
  slots: {
    from: { query: "Ahmedabad", code: "ADI", confidence: 1 },
    to: { query: "Mumbai", code: "BCT", confidence: 1 },
    date: { iso: JOURNEY_DATE, label: "Tomorrow", locked: true },
    classCode: "SL",
    passengers: 1,
    quota: "TQ",
    missing: [],
  },
  candidates: [
    { resultId: "r-12902", trainNumber: "12902", classCode: "SL", date: JOURNEY_DATE, role: "primary", reasons: [], warnings: [] },
  ],
  suggestions: [],
  disclaimer: DISCLAIMER,
};

function streamingModel(text: string): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "n1" },
          { type: "text-delta", id: "n1", delta: text },
          { type: "text-end", id: "n1" },
          { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: USAGE },
        ],
      }),
    }),
  });
}

async function runAndCollect(
  execute: (writer: UIMessageStreamWriterWithOutcome<PlannerUIMessage>) => Promise<void>,
): Promise<PlannerUIMessage | undefined> {
  const stream = createUIMessageStream<PlannerUIMessage>({ execute: ({ writer }) => execute(writer) });
  let final: PlannerUIMessage | undefined;
  for await (const message of readUIMessageStream<PlannerUIMessage>({ stream })) {
    final = message;
  }
  return final;
}

describe("sanitizeNarration", () => {
  it("strips tags, placeholders, and drops a sentence mentioning an unlisted 5-digit train number", () => {
    const raw =
      "Gujarat Mail (12902) is ready.</function_call> The plan uses {trainNumber} details. Avoid train 99999 which is unreliable.";
    const cleaned = sanitizeNarration(raw, new Set(["12902"]), JOURNEY_DATE);

    expect(cleaned).not.toContain("</function_call>");
    expect(cleaned).not.toContain("{trainNumber}");
    expect(cleaned).not.toContain("99999");
    expect(cleaned).toContain("12902");
  });

  it("drops a sentence naming a date other than the allowed journey date", () => {
    const raw = "Gujarat Mail (12902) departs tonight. It also ran on 2026-09-07 once.";
    const cleaned = sanitizeNarration(raw, new Set(["12902"]), JOURNEY_DATE);

    expect(cleaned).not.toContain("2026-09-07");
    expect(cleaned).toContain("12902");
  });

  it("keeps a clean sentence untouched", () => {
    const cleaned = sanitizeNarration("Gujarat Mail (12902) is your best bet.", new Set(["12902"]), JOURNEY_DATE);
    expect(cleaned).toBe("Gujarat Mail (12902) is your best bet.");
  });
});

describe("narrateProposal", () => {
  it("writes the sanitised model text as a single text part and reports usedModel: true", async () => {
    const model = streamingModel("Gujarat Mail (12902) is the best pick, departing 22:00.");

    let narrationOutcome: { usedModel: boolean } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { model, proposal: foundProposal, trains: [trainA], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(true);
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toContain("12902");
  });

  it("falls back to the templated summary when the model call fails or times out", async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => {
        throw new Error("upstream unavailable");
      },
    });

    let narrationOutcome: { usedModel: boolean } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { model, proposal: foundProposal, trains: [trainA], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(false);
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toBe(t("en", "summary.found", { count: 1, primary: "Gujarat Mail", number: "12902" }));
  });

  it("falls back to the templated summary when every sentence the model wrote gets sanitised away", async () => {
    // The only train it names (99999) is not in the result set, so the whole
    // sentence — and therefore the whole reply — is dropped as degenerate.
    const model = streamingModel("Take train 99999 instead, it is faster.");

    let narrationOutcome: { usedModel: boolean } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { model, proposal: foundProposal, trains: [trainA], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(false);
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toBe(t("en", "summary.found", { count: 1, primary: "Gujarat Mail", number: "12902" }));
  });

  it("uses summary.notFound and never calls the model when the proposal status is not_found", async () => {
    const model = new MockLanguageModelV4({
      doStream: async () => {
        throw new Error("narration must not call the model on a not_found proposal");
      },
    });
    const notFound: PlanProposal = { ...foundProposal, status: "not_found", candidates: [] };

    const final = await runAndCollect(async (writer) => {
      await narrateProposal(
        { model, proposal: notFound, trains: [], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW },
        writer,
        "t1",
      );
    });

    expect(model.doStreamCalls).toHaveLength(0);
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toBe(t("en", "summary.notFound"));
  });

  it("never ends a turn without a text part, in every branch", async () => {
    for (const model of [
      streamingModel("Gujarat Mail (12902) is ready."),
      new MockLanguageModelV4({
        doStream: async () => {
          throw new Error("fails");
        },
      }),
    ]) {
      const final = await runAndCollect(async (writer) => {
        await narrateProposal(
          { model, proposal: foundProposal, trains: [trainA], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW },
          writer,
          "t1",
        );
      });
      expect(final!.parts.filter(isTextPart)).toHaveLength(1);
    }
  });
});
