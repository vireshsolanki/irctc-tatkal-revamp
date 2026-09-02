import { describe, expect, it } from "vitest";
import type { TrainResult } from "@/lib/contract";
import { rankAlternatives } from "./rank";

function createMockTrain(overrides: Partial<TrainResult> & { id: string; name: string }): TrainResult {
  return {
    number: overrides.id,
    departure: "10:00",
    arrival: "18:00",
    duration: "8h 00m",
    from: "Origin",
    to: "Destination",
    runsOn: [0, 1, 2, 3, 4, 5, 6],
    illustrative: true,
    schedule: [],
    classes: [
      {
        code: "3A",
        label: "3 Tier AC",
        fare: 1000,
        availability: [
          {
            date: "2026-09-04",
            state: "AVL",
            value: "AVAILABLE 12",
            confirmChance: 85,
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe("rankAlternatives", () => {
  it("a special train ranks below an otherwise identical regular train", () => {
    const origin = createMockTrain({
      id: "orig-1",
      name: "Original Express",
    });
    const regular = createMockTrain({
      id: "reg-1",
      name: "Regular Superfast",
      isSpecial: false,
    });
    const special = createMockTrain({
      id: "spec-1",
      name: "Special Superfast",
      isSpecial: true,
    });

    const suggestions = rankAlternatives({
      trains: [origin, regular, special],
      originTrainId: "orig-1",
      originClassCode: "3A",
      originDate: "2026-09-04",
      passengerCount: 1,
    });

    const nonWaitlist = suggestions.filter((s) => !s.isWaitlist);
    expect(nonWaitlist).toHaveLength(2);
    expect(nonWaitlist[0].trainId).toBe("reg-1");
    expect(nonWaitlist[1].trainId).toBe("spec-1");
    expect(nonWaitlist[0].score).toBeGreaterThan(nonWaitlist[1].score);
    expect(nonWaitlist[0].score - nonWaitlist[1].score).toBe(5);
  });

  it("reliability fields are copied onto suggestions", () => {
    const origin = createMockTrain({
      id: "orig-1",
      name: "Original Express",
      reliability: { avgDelayMin: 15, onTimePct: 80 },
      isSpecial: false,
    });
    const altTrain = createMockTrain({
      id: "alt-1",
      name: "Alternative Express",
      reliability: { avgDelayMin: 24, onTimePct: 75 },
      isSpecial: true,
    });

    const suggestions = rankAlternatives({
      trains: [origin, altTrain],
      originTrainId: "orig-1",
      originClassCode: "3A",
      originDate: "2026-09-04",
      passengerCount: 1,
    });

    const altSuggestion = suggestions.find((s) => s.trainId === "alt-1");
    expect(altSuggestion).toBeDefined();
    expect(altSuggestion?.reliability).toEqual({ avgDelayMin: 24, onTimePct: 75 });
    expect(altSuggestion?.isSpecial).toBe(true);

    const wlSuggestion = suggestions.find((s) => s.isWaitlist);
    expect(wlSuggestion).toBeDefined();
    expect(wlSuggestion?.reliability).toEqual({ avgDelayMin: 15, onTimePct: 80 });
    expect(wlSuggestion?.isSpecial).toBe(false);
  });
});
