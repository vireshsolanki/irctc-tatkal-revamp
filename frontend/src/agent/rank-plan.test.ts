import { describe, expect, it } from "vitest";
import { rankPlan } from "./rank-plan";
import { journeyDate } from "./journey-date";
import type { ConfirmationRecord, ReliabilityRecord, Slots, TrainResult } from "./schemas";

const NOW = Date.parse("2026-09-03T10:00:00+05:30");
const JOURNEY_DATE = journeyDate(NOW); // "2026-09-04"

const SLOTS: Slots = {
  from: { query: "Ahmedabad", code: "ADI", confidence: 1 },
  to: { query: "Mumbai", code: "BCT", confidence: 1 },
  date: { iso: JOURNEY_DATE, label: "Tomorrow", locked: true },
  classCode: "SL",
  passengers: 1,
  quota: "TQ",
  missing: [],
};

function makeTrain(overrides: Partial<TrainResult> & { trainNumber: string }): TrainResult {
  return {
    resultId: `r-${overrides.trainNumber}`,
    name: `Train ${overrides.trainNumber}`,
    from: "Ahmedabad Junction",
    to: "Mumbai Central",
    fromCode: "ADI",
    toCode: "BCT",
    date: JOURNEY_DATE,
    departure: "20:00",
    arrival: "06:00",
    durationMin: 600,
    category: "superfast",
    isSpecial: false,
    plannedCount: 10,
    seats: 70,
    classes: [
      {
        code: "SL",
        label: "Sleeper",
        fare: 300,
        tatkalCharge: 100,
        availability: { state: "AVL", value: "AVL 10", confirmChance: 80 },
      },
    ],
    ...overrides,
  };
}

function makeReliability(trainNumber: string, onTimePct30d: number, avgDelayMin = 20): ReliabilityRecord {
  return {
    resultId: `rel-${trainNumber}`,
    trainNumber,
    category: "superfast",
    isSpecial: false,
    avgDelayMin,
    p90DelayMin: avgDelayMin * 2,
    onTimePct30d,
    seasonalRisk: { fogDecJan: 0.1, monsoonJunSep: 0.1, festivalOctNov: 0.1 },
    sampleDays: 90,
    asOf: "2026-09-03",
    source: "synthetic-v1",
    illustrative: true,
  };
}

function makeConfirmation(trainNumber: string, classCode: string, probability: number): ConfirmationRecord {
  return {
    resultId: `conf-${trainNumber}-${classCode}`,
    state: "AVL",
    probability,
    confidence: "high",
    basis: {},
  };
}

describe("rankPlan", () => {
  it("picks the best class (AVL > RAC > WL > CLOSED) when classCode is undefined", () => {
    const multiClassTrain = makeTrain({
      trainNumber: "12310",
      classes: [
        {
          code: "3A",
          label: "3 Tier AC",
          fare: 1200,
          tatkalCharge: 300,
          availability: { state: "WL", value: "WL 5", confirmChance: 90 },
        },
        {
          code: "SL",
          label: "Sleeper",
          fare: 400,
          tatkalCharge: 100,
          availability: { state: "AVL", value: "AVL 15", confirmChance: 85 },
        },
      ],
    });

    const slotsWithoutClass: Slots = {
      ...SLOTS,
      classCode: undefined,
    };

    const proposal = rankPlan({
      trains: [multiClassTrain],
      reliability: new Map([["12310", makeReliability("12310", 85, 25)]]),
      confirmations: new Map([
        ["12310:3A", makeConfirmation("12310", "3A", 0.9)],
        ["12310:SL", makeConfirmation("12310", "SL", 0.85)],
      ]),
      slots: slotsWithoutClass,
      language: "en",
      now: NOW,
    });

    expect(proposal.status).toBe("found");
    expect(proposal.candidates).toHaveLength(1);
    expect(proposal.candidates[0].classCode).toBe("SL");
  });

  it("filters candidates exceeding maxDelayMin and sets reason.delay first", () => {
    const punctual = makeTrain({ trainNumber: "12310" });
    const late = makeTrain({ trainNumber: "12394" });

    const slotsWithDelay: Slots = {
      ...SLOTS,
      preferences: { maxDelayMin: 30 },
    };

    const proposal = rankPlan({
      trains: [punctual, late],
      reliability: new Map([
        ["12310", makeReliability("12310", 90, 20)],
        ["12394", makeReliability("12394", 60, 55)],
      ]),
      confirmations: new Map([
        ["12310:SL", makeConfirmation("12310", "SL", 0.9)],
        ["12394:SL", makeConfirmation("12394", "SL", 0.85)],
      ]),
      slots: slotsWithDelay,
      language: "en",
      now: NOW,
    });

    expect(proposal.status).toBe("found");
    expect(proposal.candidates).toHaveLength(1);
    expect(proposal.candidates[0].trainNumber).toBe("12310");
    // Reason citing delay should be first
    expect(proposal.candidates[0].reasons[0].text.toLowerCase()).toContain("min late");
    expect(proposal.constraintUnmet).toBeUndefined();
  });

  it("keeps all candidates and sets constraintUnmet when maxDelayMin filters out all trains", () => {
    const late1 = makeTrain({ trainNumber: "12310" });
    const late2 = makeTrain({ trainNumber: "12394" });

    const slotsWithStrictDelay: Slots = {
      ...SLOTS,
      preferences: { maxDelayMin: 15 },
    };

    const proposal = rankPlan({
      trains: [late1, late2],
      reliability: new Map([
        ["12310", makeReliability("12310", 70, 30)],
        ["12394", makeReliability("12394", 65, 45)],
      ]),
      confirmations: new Map([
        ["12310:SL", makeConfirmation("12310", "SL", 0.85)],
        ["12394:SL", makeConfirmation("12394", "SL", 0.8)],
      ]),
      slots: slotsWithStrictDelay,
      language: "en",
      now: NOW,
    });

    expect(proposal.status).toBe("found");
    expect(proposal.candidates).toHaveLength(2);
    expect(proposal.constraintUnmet).toContain("maxDelayMin");
  });

  it("limits output to exactly 2 candidates (1 primary + 1 backup) when many trains are available", () => {
    const t1 = makeTrain({ trainNumber: "11111" });
    const t2 = makeTrain({ trainNumber: "22222" });
    const t3 = makeTrain({ trainNumber: "33333" });
    const t4 = makeTrain({ trainNumber: "44444" });

    const reliability = new Map([
      ["11111", makeReliability("11111", 90)],
      ["22222", makeReliability("22222", 85)],
      ["33333", makeReliability("33333", 80)],
      ["44444", makeReliability("44444", 75)],
    ]);

    const confirmations = new Map([
      ["11111:SL", makeConfirmation("11111", "SL", 0.9)],
      ["22222:SL", makeConfirmation("22222", "SL", 0.85)],
      ["33333:SL", makeConfirmation("33333", "SL", 0.8)],
      ["44444:SL", makeConfirmation("44444", "SL", 0.75)],
    ]);

    const proposal = rankPlan({
      trains: [t1, t2, t3, t4],
      reliability,
      confirmations,
      slots: SLOTS,
      language: "en",
      now: NOW,
    });

    expect(proposal.status).toBe("found");
    expect(proposal.candidates).toHaveLength(2);
    expect(proposal.candidates[0].role).toBe("primary");
    expect(proposal.candidates[1].role).toBe("backup");
  });

  it("ranks a regular train primary over a higher-scoring special train (specials are backups at best)", () => {
    const special = makeTrain({
      trainNumber: "04202",
      isSpecial: true,
      classes: [
        { code: "SL", label: "Sleeper", fare: 250, tatkalCharge: 100, availability: { state: "AVL", value: "AVL 20", confirmChance: 99 } },
      ],
    });
    const regular = makeTrain({
      trainNumber: "12394",
      isSpecial: false,
      classes: [
        { code: "SL", label: "Sleeper", fare: 520, tatkalCharge: 156, availability: { state: "AVL", value: "AVL 10", confirmChance: 50 } },
      ],
    });

    const reliability = new Map([
      ["04202", makeReliability("04202", 95)],
      ["12394", makeReliability("12394", 70)],
    ]);
    const confirmations = new Map([
      ["04202:SL", makeConfirmation("04202", "SL", 0.99)],
      ["12394:SL", makeConfirmation("12394", "SL", 0.5)],
    ]);

    const proposal = rankPlan({ trains: [special, regular], reliability, confirmations, slots: SLOTS, language: "en", now: NOW });

    expect(proposal.status).toBe("found");
    const primary = proposal.candidates.find((c) => c.role === "primary");
    expect(primary?.trainNumber).toBe("12394");

    const specialCandidate = proposal.candidates.find((c) => c.trainNumber === "04202");
    expect(specialCandidate?.role).toBe("backup");
    expect(specialCandidate?.warnings).toContain("special_train");
  });

  it("never ranks an oversubscribed train primary when a non-oversubscribed alternative exists", () => {
    const oversubscribed = makeTrain({
      trainNumber: "22406",
      plannedCount: 61,
      seats: 24,
      classes: [
        { code: "SL", label: "Sleeper", fare: 400, tatkalCharge: 150, availability: { state: "WL", value: "WL 5", confirmChance: 99 } },
      ],
    });
    const regular = makeTrain({
      trainNumber: "12658",
      plannedCount: 8,
      seats: 70,
      classes: [
        { code: "SL", label: "Sleeper", fare: 188, tatkalCharge: 100, availability: { state: "AVL", value: "AVL 14", confirmChance: 50 } },
      ],
    });

    const reliability = new Map([
      ["22406", makeReliability("22406", 95)],
      ["12658", makeReliability("12658", 70)],
    ]);
    const confirmations = new Map([
      ["22406:SL", makeConfirmation("22406", "SL", 0.99)],
      ["12658:SL", makeConfirmation("12658", "SL", 0.5)],
    ]);

    const proposal = rankPlan({ trains: [oversubscribed, regular], reliability, confirmations, slots: SLOTS, language: "en", now: NOW });

    const oversubscribedCandidate = proposal.candidates.find((c) => c.trainNumber === "22406");
    expect(oversubscribedCandidate?.role).toBe("backup");
    expect(oversubscribedCandidate?.warnings).toContain("oversubscribed");

    const primary = proposal.candidates.find((c) => c.role === "primary");
    expect(primary?.trainNumber).toBe("12658");
  });

  it("returns not_found with exactly three i18n suggestions when no trains are given", () => {
    const proposal = rankPlan({ trains: [], reliability: new Map(), confirmations: new Map(), slots: SLOTS, language: "en", now: NOW });

    expect(proposal.status).toBe("not_found");
    expect(proposal.candidates).toHaveLength(0);
    expect(proposal.suggestions).toEqual(["Try a nearby station", "Try another class", "Open Quick mode"]);
  });

  it("dates every candidate journeyDate(now), never the train's own raw date field", () => {
    const train = makeTrain({ trainNumber: "12902", date: "2099-01-01" });
    const proposal = rankPlan({
      trains: [train],
      reliability: new Map([["12902", makeReliability("12902", 84)]]),
      confirmations: new Map([["12902:SL", makeConfirmation("12902", "SL", 0.9)]]),
      slots: SLOTS,
      language: "en",
      now: NOW,
    });

    expect(proposal.status).toBe("found");
    for (const candidate of proposal.candidates) {
      expect(candidate.date).toBe(JOURNEY_DATE);
    }
  });
});
