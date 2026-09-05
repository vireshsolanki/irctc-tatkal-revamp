import { afterEach, describe, expect, it, vi } from "vitest";
import { createUIMessageStream, readUIMessageStream, type UIMessageStreamWriterWithOutcome } from "ai";
import { t } from "@/i18n";
import { narrateProposal, sanitizeNarration, splitSentences } from "./narration";
import { journeyDate } from "./journey-date";
import { DISCLAIMER, type PlanProposal, type ResultDigest } from "./schemas";
import { isTextPart, type PlannerUIMessage } from "./stream-parts";

const NOW = Date.parse("2026-09-03T10:00:00+05:30");
const JOURNEY_DATE = journeyDate(NOW); // "2026-09-04"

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

const sampleDigest: ResultDigest = {
  journeyDate: JOURNEY_DATE,
  from: { code: "ADI", name: "Ahmedabad Junction" },
  to: { code: "BCT", name: "Mumbai Central" },
  candidates: [
    {
      role: "primary",
      trainNumber: "12902",
      name: "Gujarat Mail",
      departure: "22:00",
      arrival: "06:45",
      durationMin: 525,
      classCode: "SL",
      availability: "AVL 12",
      confirmProbability: 0.92,
      fare: 254,
      avgDelayMin: 18,
      onTimePct: 84,
      warnings: [],
    },
  ],
  others: [],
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

describe("splitSentences", () => {
  it("splits '85.3% on time. Next sentence.' into two sentences with first intact", () => {
    const sentences = splitSentences("85.3% on time. Next sentence.");
    expect(sentences).toEqual(["85.3% on time.", "Next sentence."]);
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
        { proposal: foundProposal, digest: sampleDigest, language: "en", now: NOW, fetchImpl, apiKey: "test-key" },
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

  it("empty content → template fallback with intro and found summary and primary delay", async () => {
    const fetchImpl = mockFetchJson("");

    let narrationOutcome: { usedModel: boolean; reason?: string } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: foundProposal, digest: sampleDigest, language: "en", now: NOW, fetchImpl, apiKey: "test-key" },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(false);
    expect(narrationOutcome?.reason).toBe("empty");
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    const expected = `${t("en", "results.intro")} ${t("en", "summary.found", { count: 1, primary: "Gujarat Mail", number: "12902" })} ${t("en", "summary.primaryDelay", { primaryName: "Gujarat Mail", number: "12902", minutes: 18, pct: 84 })}`;
    expect(textParts[0].text).toBe(expected);
  });

  it("fetch rejects/timeouts → template fallback with reason: timeout", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("upstream timeout");
    }) as unknown as typeof fetch;

    let narrationOutcome: { usedModel: boolean; reason?: string } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: foundProposal, digest: sampleDigest, language: "en", now: NOW, fetchImpl, apiKey: "test-key" },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(false);
    expect(narrationOutcome?.reason).toBe("timeout");
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    const expected = `${t("en", "results.intro")} ${t("en", "summary.found", { count: 1, primary: "Gujarat Mail", number: "12902" })} ${t("en", "summary.primaryDelay", { primaryName: "Gujarat Mail", number: "12902", minutes: 18, pct: 84 })}`;
    expect(textParts[0].text).toBe(expected);
  });

  it("a sentence naming an unknown train is dropped", async () => {
    const fetchImpl = mockFetchJson(
      "Gujarat Mail (12902) is confirmed for travel. Train 99999 has no seats and is unlisted.",
    );

    let narrationOutcome: { usedModel: boolean } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: foundProposal, digest: sampleDigest, language: "en", now: NOW, fetchImpl, apiKey: "test-key" },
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

    let narrationOutcome: { usedModel: boolean; reason?: string } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: foundProposal, digest: sampleDigest, language: "en", now: NOW, fetchImpl, apiKey: "test-key" },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(false);
    expect(narrationOutcome?.reason).toBe("sanitised_empty");
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    const expected = `${t("en", "results.intro")} ${t("en", "summary.found", { count: 1, primary: "Gujarat Mail", number: "12902" })} ${t("en", "summary.primaryDelay", { primaryName: "Gujarat Mail", number: "12902", minutes: 18, pct: 84 })}`;
    expect(textParts[0].text).toBe(expected);
  });

  it("fallback text with a delay constraint (EN)", async () => {
    const delayProposal: PlanProposal = {
      ...foundProposal,
      slots: { ...foundProposal.slots, preferences: { maxDelayMin: 60 } },
      candidates: [
        { resultId: "r-12902", trainNumber: "12902", classCode: "SL", date: JOURNEY_DATE, role: "primary", reasons: [], warnings: [] },
        { resultId: "r-12934", trainNumber: "12934", classCode: "CC", date: JOURNEY_DATE, role: "backup", reasons: [], warnings: [] },
      ],
    };
    const delayDigest: ResultDigest = {
      ...sampleDigest,
      constraints: { maxDelayMin: 60 },
      candidates: [
        sampleDigest.candidates[0],
        {
          role: "backup",
          trainNumber: "12934",
          name: "Karnavati Express",
          departure: "05:00",
          arrival: "12:30",
          durationMin: 450,
          classCode: "CC",
          availability: "AVL 5",
          fare: 450,
          avgDelayMin: 25,
          onTimePct: 78,
          warnings: [],
        },
      ],
    };

    const fetchImpl = mockFetchJson("");
    let narrationOutcome: { usedModel: boolean; reason?: string } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: delayProposal, digest: delayDigest, language: "en", now: NOW, fetchImpl, apiKey: "test-key" },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(false);
    expect(narrationOutcome?.reason).toBe("empty");
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toBe(
      "Here are the best Tatkal options. Gujarat Mail (12902) usually runs 18 min late (84% on time), within your 60-minute limit. Backup: Karnavati Express (12934), about 25 min late.",
    );
  });

  it("fallback text with a delay constraint (Hinglish variant)", async () => {
    const delayProposal: PlanProposal = {
      ...foundProposal,
      slots: { ...foundProposal.slots, preferences: { maxDelayMin: 60 } },
      candidates: [
        { resultId: "r-12902", trainNumber: "12902", classCode: "SL", date: JOURNEY_DATE, role: "primary", reasons: [], warnings: [] },
        { resultId: "r-12934", trainNumber: "12934", classCode: "CC", date: JOURNEY_DATE, role: "backup", reasons: [], warnings: [] },
      ],
    };
    const delayDigest: ResultDigest = {
      ...sampleDigest,
      constraints: { maxDelayMin: 60 },
      candidates: [
        sampleDigest.candidates[0],
        {
          role: "backup",
          trainNumber: "12934",
          name: "Karnavati Express",
          departure: "05:00",
          arrival: "12:30",
          durationMin: 450,
          classCode: "CC",
          availability: "AVL 5",
          fare: 450,
          avgDelayMin: 25,
          onTimePct: 78,
          warnings: [],
        },
      ],
    };

    const fetchImpl = mockFetchJson("");
    let narrationOutcome: { usedModel: boolean; reason?: string } | undefined;
    const final = await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        {
          proposal: delayProposal,
          digest: delayDigest,
          language: "hi",
          replyHint: "latin-hindi",
          now: NOW,
          fetchImpl,
          apiKey: "test-key",
        },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(false);
    expect(narrationOutcome?.reason).toBe("empty");
    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toBe(
      "Yeh kal ke best Tatkal vikalp hain. Gujarat Mail (12902) aam taur par 18 min late chalti hai (84% on time), aapki 60-minute limit ke andar. Backup: Karnavati Express (12934), lagbhag 25 min late.",
    );
  });

  it("uses summary.constraintUnmet first when constraintUnmet includes maxDelayMin (EN and Hinglish)", async () => {
    const unmetProposal: PlanProposal = {
      ...foundProposal,
      slots: { ...foundProposal.slots, preferences: { maxDelayMin: 15 } },
      candidates: [
        { resultId: "r-12902", trainNumber: "12902", classCode: "SL", date: JOURNEY_DATE, role: "primary", reasons: [], warnings: [] },
        { resultId: "r-12934", trainNumber: "12934", classCode: "CC", date: JOURNEY_DATE, role: "backup", reasons: [], warnings: [] },
      ],
      constraintUnmet: ["maxDelayMin"],
    };
    const unmetDigest: ResultDigest = {
      ...sampleDigest,
      constraints: { maxDelayMin: 15 },
      candidates: [
        sampleDigest.candidates[0],
        {
          role: "backup",
          trainNumber: "12934",
          name: "Karnavati Express",
          departure: "05:00",
          arrival: "12:30",
          durationMin: 450,
          classCode: "CC",
          availability: "AVL 5",
          fare: 450,
          avgDelayMin: 25,
          onTimePct: 78,
          warnings: [],
        },
      ],
      constraintUnmet: ["maxDelayMin"],
    };

    // EN
    const fetchImplEn = mockFetchJson("");
    const finalEn = await runAndCollect(async (writer) => {
      await narrateProposal(
        { proposal: unmetProposal, digest: unmetDigest, language: "en", now: NOW, fetchImpl: fetchImplEn, apiKey: "test-key" },
        writer,
        "t1",
      );
    });
    const textPartsEn = finalEn!.parts.filter(isTextPart);
    expect(textPartsEn[0].text).toBe(
      "No train met that limit, so these are the closest. Here are the best Tatkal options. Gujarat Mail (12902) usually runs 18 min late (84% on time), within your 15-minute limit. Backup: Karnavati Express (12934), about 25 min late.",
    );

    // Hinglish
    const fetchImplHi = mockFetchJson("");
    const finalHi = await runAndCollect(async (writer) => {
      await narrateProposal(
        {
          proposal: unmetProposal,
          digest: unmetDigest,
          language: "hi",
          replyHint: "latin-hindi",
          now: NOW,
          fetchImpl: fetchImplHi,
          apiKey: "test-key",
        },
        writer,
        "t1",
      );
    });
    const textPartsHi = finalHi!.parts.filter(isTextPart);
    expect(textPartsHi[0].text).toBe(
      "Koyi train limit ke andar nahi mili, yeh sabse paas hain. Yeh kal ke best Tatkal vikalp hain. Gujarat Mail (12902) aam taur par 18 min late chalti hai (84% on time), aapki 15-minute limit ke andar. Backup: Karnavati Express (12934), lagbhag 25 min late.",
    );
  });

  it("reports reason: http_<status> on non-ok HTTP response", async () => {
    const fetchImpl = mockFetchJson(null, undefined, 500);

    let narrationOutcome: { usedModel: boolean; reason?: string } | undefined;
    await runAndCollect(async (writer) => {
      narrationOutcome = await narrateProposal(
        { proposal: foundProposal, digest: sampleDigest, language: "en", now: NOW, fetchImpl, apiKey: "test-key" },
        writer,
        "t1",
      );
    });

    expect(narrationOutcome?.usedModel).toBe(false);
    expect(narrationOutcome?.reason).toBe("http_500");
  });

  it("skips fetch when the proposal status is not found", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("narration must not call fetch on a not_found proposal");
    }) as unknown as typeof fetch;
    const notFound: PlanProposal = { ...foundProposal, status: "not_found", candidates: [] };

    const final = await runAndCollect(async (writer) => {
      await narrateProposal(
        { proposal: notFound, digest: { ...sampleDigest, candidates: [] }, language: "en", now: NOW, fetchImpl, apiKey: "test-key" },
        writer,
        "t1",
      );
    });

    expect(fetchImpl).not.toHaveBeenCalled();
    const textParts = final?.parts.filter(isTextPart) ?? [];
    expect(textParts).toHaveLength(0);
  });

  it("never ends a found turn without a text part, in every branch", async () => {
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
          { proposal: foundProposal, digest: sampleDigest, language: "en", now: NOW, fetchImpl, apiKey: "test-key" },
          writer,
          "t1",
        );
      });
      expect(final!.parts.filter(isTextPart)).toHaveLength(1);
    }
  });
});
