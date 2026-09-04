import { afterEach, describe, expect, it, vi } from "vitest";
import { createUIMessageStream, readUIMessageStream, type UIMessageStreamWriterWithOutcome } from "ai";
import { t } from "@/i18n";
import { narrateProposal, sanitizeNarration } from "./narration";
import { journeyDate } from "./journey-date";
import { DISCLAIMER, type PlanProposal, type TrainResult } from "./schemas";
import { isTextPart, type PlannerUIMessage } from "./stream-parts";

const NOW = Date.parse("2026-09-03T10:00:00+05:30");
const JOURNEY_DATE = journeyDate(NOW); // "2026-09-04"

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

function mockFetchJson(
  content: string | null,
  usage = { prompt_tokens: 20, completion_tokens: 30 },
  status = 200,
): typeof fetch {
  return vi.fn(async () => {
    if (status !== 200) {
      return new Response("Internal Server Error", { status });
    }
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: { content },
            finish_reason: "stop",
          },
        ],
        usage,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as unknown as typeof fetch;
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
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prose returned → sanitised text written and reports usedModel: true", async () => {
    const fetchImpl = mockFetchJson("Gujarat Mail (12902) is the best pick, departing 22:00.");

    let narrationOutcome: { usedModel: boolean; usage?: { inputTokens?: number; outputTokens?: number } } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: foundProposal, trains: [trainA], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW, fetchImpl },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(true);
    expect(narrationOutcome?.usage?.inputTokens).toBe(20);
    expect(narrationOutcome?.usage?.outputTokens).toBe(30);
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toContain("12902");
    expect(textParts[0].text).toBe("Gujarat Mail (12902) is the best pick, departing 22:00.");
  });

  it("empty content → template fallback", async () => {
    const fetchImpl = mockFetchJson("");

    let narrationOutcome: { usedModel: boolean } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: foundProposal, trains: [trainA], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW, fetchImpl },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(false);
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toBe(t("en", "summary.found", { count: 1, primary: "Gujarat Mail", number: "12902" }));
  });

  it("fetch rejects/timeouts → template fallback", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("upstream timeout");
    }) as unknown as typeof fetch;

    let narrationOutcome: { usedModel: boolean } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: foundProposal, trains: [trainA], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW, fetchImpl },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(false);
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toBe(t("en", "summary.found", { count: 1, primary: "Gujarat Mail", number: "12902" }));
  });

  it("a sentence naming an unknown train is dropped", async () => {
    const fetchImpl = mockFetchJson(
      "Gujarat Mail (12902) is confirmed for travel. Train 99999 has no seats and is unlisted.",
    );

    let narrationOutcome: { usedModel: boolean } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: foundProposal, trains: [trainA], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW, fetchImpl },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(true);
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toContain("12902");
    expect(textParts[0].text).not.toContain("99999");
  });

  it("falls back to the templated summary when every sentence the model wrote gets sanitised away", async () => {
    const fetchImpl = mockFetchJson("Take train 99999 instead, it is faster.");

    let narrationOutcome: { usedModel: boolean } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: foundProposal, trains: [trainA], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW, fetchImpl },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(false);
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toBe(t("en", "summary.found", { count: 1, primary: "Gujarat Mail", number: "12902" }));
  });

  it("uses summary.notFound and never calls fetch when the proposal status is not_found", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("narration must not call fetch on a not_found proposal");
    }) as unknown as typeof fetch;
    const notFound: PlanProposal = { ...foundProposal, status: "not_found", candidates: [] };

    const final = await runAndCollect(async (writer) => {
      await narrateProposal(
        { proposal: notFound, trains: [], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW, fetchImpl },
        writer,
        "t1",
      );
    });

    expect(fetchImpl).not.toHaveBeenCalled();
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toBe(t("en", "summary.notFound"));
  });

  it("supports global fetch stubbing via vi.stubGlobal", async () => {
    const globalFetch = mockFetchJson("Gujarat Mail (12902) is ready.");
    vi.stubGlobal("fetch", globalFetch);

    let narrationOutcome: { usedModel: boolean } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: foundProposal, trains: [trainA], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(true);
    expect(globalFetch).toHaveBeenCalledOnce();
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toBe("Gujarat Mail (12902) is ready.");
  });

  it("never ends a turn without a text part, in every branch", async () => {
    const cases: Array<typeof fetch> = [
      mockFetchJson("Gujarat Mail (12902) is ready."),
      vi.fn(async () => {
        throw new Error("fails");
      }) as unknown as typeof fetch,
      mockFetchJson(null, undefined, 500),
      mockFetchJson(""),
      mockFetchJson("Take train 99999."),
    ];

    for (const fetchImpl of cases) {
      const final = await runAndCollect(async (writer) => {
        await narrateProposal(
          { proposal: foundProposal, trains: [trainA], reliability: new Map(), confirmations: new Map(), language: "en", now: NOW, fetchImpl },
          writer,
          "t1",
        );
      });
      expect(final!.parts.filter(isTextPart)).toHaveLength(1);
    }
  });
});
