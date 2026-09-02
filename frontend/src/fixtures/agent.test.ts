import { describe, it, expect } from "vitest";
import {
  FIXTURE_SCENARIOS,
  confirmationFor,
  fixtureParts,
  plannerTrains,
  proposals,
  reliabilityRecords,
  slotsFor,
  windowFor,
} from "./agent";
import {
  ConfirmationRecordSchema,
  PlanProposalSchema,
  ReliabilityRecordSchema,
  SlotsSchema,
  TrainResultSchema,
  WindowRecordSchema,
} from "@/agent/schemas";

describe("agent fixtures", () => {
  it("slots parse against SlotsSchema for each scenario", () => {
    for (const s of FIXTURE_SCENARIOS) {
      const slots = slotsFor(s);
      expect(() => SlotsSchema.parse(slots)).not.toThrow();
    }
  });

  it("non-null proposals parse against PlanProposalSchema", () => {
    for (const s of FIXTURE_SCENARIOS) {
      const proposal = proposals[s];
      if (proposal !== null) {
        expect(() => PlanProposalSchema.parse(proposal)).not.toThrow();
      }
    }
  });

  it("all planner trains parse against TrainResultSchema", () => {
    for (const train of Object.values(plannerTrains)) {
      expect(() => TrainResultSchema.parse(train)).not.toThrow();
    }
  });

  it("all reliability records parse against ReliabilityRecordSchema", () => {
    for (const record of Object.values(reliabilityRecords)) {
      expect(() => ReliabilityRecordSchema.parse(record)).not.toThrow();
    }
  });

  it("confirmation and window records parse against schemas", () => {
    const conf = confirmationFor("12902", "SL");
    expect(() => ConfirmationRecordSchema.parse(conf)).not.toThrow();
    const win = windowFor("12902", "SL");
    expect(() => WindowRecordSchema.parse(win)).not.toThrow();
  });

  it("when missing is non-empty no part type starts with tool-", () => {
    for (const s of FIXTURE_SCENARIOS) {
      const slots = slotsFor(s);
      if (slots.missing.length > 0) {
        const parts = fixtureParts(s);
        for (const part of parts) {
          expect(part.type.startsWith("tool-")).toBe(false);
        }
      }
    }
  });

  it("travel dates in fixtureParts contain no date matching other days in September", () => {
    for (const s of FIXTURE_SCENARIOS) {
      const parts = fixtureParts(s);
      const json = JSON.stringify(parts);
      // Train / candidate journey date must always be 2026-09-05
      const dateMatches = Array.from(json.matchAll(/"date":\s*"([^"]+)"/g)).map((m) => m[1]);
      for (const d of dateMatches) {
        expect(d).not.toMatch(/2026-09-(0[1-4]|0[6-9]|[1-3]\d)/);
      }
    }
  });
});
