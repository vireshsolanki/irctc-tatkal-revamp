import { describe, expect, it } from "vitest";
import { validateProposal } from "./grounding";
import { DISCLAIMER, type PlanProposal } from "./schemas";
import { journeyDate } from "./journey-date";

describe("grounding - validateProposal", () => {
  const nowEpoch = Date.parse("2026-09-03T10:00:00+05:30");
  const expectedDate = journeyDate(nowEpoch); // "2026-09-04"

  const baseProposal: PlanProposal = {
    status: "found",
    slots: {
      from: { query: "NDLS", code: "NDLS", confidence: 1 },
      to: { query: "MMCT", code: "MMCT", confidence: 1 },
      date: { iso: expectedDate, label: "Tomorrow · Fri 4 Sep", locked: true },
      classCode: "3A",
      passengers: 1,
      quota: "TQ",
      missing: [],
    },
    candidates: [
      {
        resultId: "res_12951",
        trainNumber: "12951",
        classCode: "3A",
        date: expectedDate,
        role: "primary",
        reasons: [
          { text: "Fastest option", resultId: "res_12951" },
          { text: "High reliability", resultId: "rel_12951" },
        ],
        warnings: [],
      },
    ],
    suggestions: ["Book immediately"],
    disclaimer: DISCLAIMER,
  };

  it("candidate dated another day is stripped", () => {
    const wrongDateProposal: PlanProposal = {
      ...baseProposal,
      candidates: [
        {
          ...baseProposal.candidates[0],
          date: "2026-09-10", // wrong date
        },
      ],
    };

    const results = new Map<string, unknown>();
    results.set("res_12951", {
      trainNumber: "12951",
      classes: [{ code: "3A" }],
    });

    const validated = validateProposal(wrongDateProposal, results, nowEpoch);

    expect(validated.stripped).toContain("res_12951");
    expect(validated.proposal.candidates).toHaveLength(0);
    expect(validated.proposal.status).toBe("not_found");
  });

  it("unknown reason resultId is dropped and recorded as reason:<resultId>", () => {
    const results = new Map<string, unknown>();
    // res_12951 exists, but rel_12951 does not
    results.set("res_12951", {
      trainNumber: "12951",
      classes: [{ code: "3A" }],
    });

    const validated = validateProposal(baseProposal, results, nowEpoch);

    expect(validated.stripped).toContain("reason:rel_12951");
    expect(validated.proposal.candidates).toHaveLength(1);
    expect(validated.proposal.candidates[0].reasons).toEqual([
      { text: "Fastest option", resultId: "res_12951" },
    ]);
  });

  it("found proposal with zero survivors becomes not_found with suggestions preserved or defaulted", () => {
    const proposalEmptySuggestions: PlanProposal = {
      ...baseProposal,
      suggestions: [],
      candidates: [
        {
          resultId: "res_nonexistent",
          trainNumber: "12345",
          classCode: "3A",
          date: expectedDate,
          role: "primary",
          reasons: [],
          warnings: [],
        },
      ],
    };

    const results = new Map<string, unknown>(); // empty results
    const validated = validateProposal(proposalEmptySuggestions, results, nowEpoch);

    expect(validated.proposal.status).toBe("not_found");
    expect(validated.proposal.candidates).toHaveLength(0);
    expect(validated.proposal.suggestions).toEqual(["Try another class"]);
    expect(validated.proposal.disclaimer).toBe(DISCLAIMER);
  });

  it("surviving candidate keeps matching classes and valid reasons", () => {
    const results = new Map<string, unknown>();
    results.set("res_12951", {
      trainNumber: "12951",
      classes: [{ code: "3A" }, { code: "2A" }],
    });
    results.set("rel_12951", {
      trainNumber: "12951",
      avgDelayMin: 5,
    });

    const validated = validateProposal(baseProposal, results, nowEpoch);

    expect(validated.stripped).toHaveLength(0);
    expect(validated.proposal.status).toBe("found");
    expect(validated.proposal.candidates).toHaveLength(1);
    expect(validated.proposal.candidates[0].reasons).toHaveLength(2);
    expect(validated.proposal.disclaimer).toBe(DISCLAIMER);
  });
});
