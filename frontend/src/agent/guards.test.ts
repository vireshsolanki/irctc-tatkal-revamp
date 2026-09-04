import { describe, expect, it } from "vitest";
import { applyGate, confirmSlots } from "./guards";
import { resolveStation } from "./testing/stations";
import type { Extraction } from "./schemas";

describe("guards - slot gate", () => {
  const now = Date.parse("2026-09-03T10:00:00+05:30");
  const deps = {
    now,
    language: "hi" as const,
    resolveStation,
  };

  it("'Mumbai jaana hai' (from missing) → action ask, questionKey ask.from, no code invented", async () => {
    const extracted: Extraction = {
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
    };

    const result = await applyGate(extracted, undefined, deps);

    expect(result.action).toBe("ask");
    expect(result.questionKey).toBe("ask.from");
    expect(result.slots.from).toBeUndefined();
    expect(result.slots.to?.code).toBeDefined(); // Mumbai resolved to a station
    expect(result.slots.missing).toEqual(["from", "classCode"]);
  });

  it("'Delhi se Patna, sleeper, 3 log' → search-ready after confirm with codes resolved and passengers 3", async () => {
    const extracted: Extraction = {
      from: "Delhi",
      to: "Patna",
      classCode: "SL",
      passengers: 3,
      quota: "TQ",
      dateText: null,
      departAfter: null,
      departBefore: null,
      avoidSpecial: null,
      language: "hi",
    };

    // First pass: slots require confirmation
    const gateResult1 = await applyGate(extracted, undefined, deps);
    expect(gateResult1.action).toBe("confirm");
    expect(gateResult1.slots.needsConfirm).toBe(true);
    expect(gateResult1.slots.from?.code).toBe("NDLS");
    expect(gateResult1.slots.to?.code).toBe("PNBE");
    expect(gateResult1.slots.classCode).toBe("SL");
    expect(gateResult1.slots.passengers).toBe(3);
    expect(gateResult1.slots.missing).toEqual([]);

    // User confirms slots
    const confirmed = confirmSlots(gateResult1.slots);
    expect(confirmed.needsConfirm).toBe(false);

    // Second pass: after confirm with no slot changes, ready to search
    const noNewExtraction: Extraction = {
      from: null,
      to: null,
      classCode: null,
      passengers: null,
      quota: null,
      dateText: null,
      departAfter: null,
      departBefore: null,
      avoidSpecial: null,
      language: "hi",
    };
    const gateResult2 = await applyGate(noNewExtraction, confirmed, deps);
    expect(gateResult2.action).toBe("search");
    expect(gateResult2.slots.needsConfirm).toBe(false);
  });

  it("'agle somvar Delhi se Patna' → date stays tomorrow, date.requested set, noteKey note.otherDay", async () => {
    const extracted: Extraction = {
      from: "Delhi",
      to: "Patna",
      classCode: null,
      passengers: null,
      quota: null,
      dateText: "agle somvar",
      departAfter: null,
      departBefore: null,
      avoidSpecial: null,
      language: "hi",
    };

    const result = await applyGate(extracted, undefined, deps);

    // Tomorrow is 2026-09-04
    expect(result.slots.date.iso).toBe("2026-09-04");
    expect(result.slots.date.locked).toBe(true);

    // Requested is set to Monday 2026-09-07
    expect(result.slots.date.requested).toBeDefined();
    expect(result.slots.date.requested?.text).toContain("agle somvar");
    expect(result.slots.date.requested?.iso).toBe("2026-09-07");

    // noteKey is set
    expect(result.noteKey).toBe("note.otherDay");

    // classCode is missing
    expect(result.action).toBe("ask");
    expect(result.questionKey).toBe("ask.classCode");
  });

  it("clamps >4 passengers to 4 and <1 to 1", async () => {
    const extractedOver: Extraction = {
      from: "NDLS",
      to: "PNBE",
      classCode: "3A",
      passengers: 8,
      quota: null,
      dateText: null,
      departAfter: null,
      departBefore: null,
      avoidSpecial: null,
      language: "en",
    };
    const resultOver = await applyGate(extractedOver, undefined, { ...deps, language: "en" });
    expect(resultOver.slots.passengers).toBe(4);

    const extractedUnder: Extraction = {
      ...extractedOver,
      passengers: 0,
    };
    const resultUnder = await applyGate(extractedUnder, undefined, { ...deps, language: "en" });
    expect(resultUnder.slots.passengers).toBe(1);
  });

  it("never invents a station code for an unmatched query", async () => {
    const extracted: Extraction = {
      from: "xyzunknownplace",
      to: "PNBE",
      classCode: "SL",
      passengers: 1,
      quota: null,
      dateText: null,
      departAfter: null,
      departBefore: null,
      avoidSpecial: null,
      language: "en",
    };
    const result = await applyGate(extracted, undefined, { ...deps, language: "en" });
    expect(result.slots.from?.code).toBeUndefined();
    expect(result.slots.from?.confidence).toBe(0);
    expect(result.slots.missing).toContain("from");
    expect(result.action).toBe("ask");
    expect(result.questionKey).toBe("ask.from");
  });

  describe("station resolution order", () => {
    it("'Mumbai' → BCT with candidates", async () => {
      const extracted: Extraction = {
        from: "Mumbai",
        to: "PNBE",
        classCode: "SL",
        passengers: 1,
        quota: null,
        dateText: null,
        departAfter: null,
        departBefore: null,
        avoidSpecial: null,
        language: "en",
      };
      const result = await applyGate(extracted, undefined, deps);
      expect(result.slots.from?.code).toBe("BCT");
      expect(result.slots.from?.confidence).toBe(0.9);
      expect(result.slots.from?.candidates).toBeDefined();
      expect(result.slots.from?.candidates?.length).toBeGreaterThan(0);
      expect(result.slots.from?.candidates).not.toContain("BCT");
    });

    it("'Bombay' → BCT", async () => {
      const extracted: Extraction = {
        from: "Bombay",
        to: "PNBE",
        classCode: "SL",
        passengers: 1,
        quota: null,
        dateText: null,
        departAfter: null,
        departBefore: null,
        avoidSpecial: null,
        language: "en",
      };
      const result = await applyGate(extracted, undefined, deps);
      expect(result.slots.from?.code).toBe("BCT");
      expect(result.slots.from?.confidence).toBe(0.9);
    });

    it("'मुंबई' → BCT", async () => {
      const extracted: Extraction = {
        from: "मुंबई",
        to: "PNBE",
        classCode: "SL",
        passengers: 1,
        quota: null,
        dateText: null,
        departAfter: null,
        departBefore: null,
        avoidSpecial: null,
        language: "hi",
      };
      const result = await applyGate(extracted, undefined, deps);
      expect(result.slots.from?.code).toBe("BCT");
      expect(result.slots.from?.confidence).toBe(0.9);
    });

    it("'Ahmdabad' → ADI", async () => {
      const extracted: Extraction = {
        from: "Ahmdabad",
        to: "BCT",
        classCode: "SL",
        passengers: 1,
        quota: null,
        dateText: null,
        departAfter: null,
        departBefore: null,
        avoidSpecial: null,
        language: "en",
      };
      const result = await applyGate(extracted, undefined, deps);
      expect(result.slots.from?.code).toBe("ADI");
      expect(result.slots.from?.confidence).toBe(0.9);
    });

    it("an exact 'BDTS' stays BDTS", async () => {
      const extracted: Extraction = {
        from: "BDTS",
        to: "ADI",
        classCode: "SL",
        passengers: 1,
        quota: null,
        dateText: null,
        departAfter: null,
        departBefore: null,
        avoidSpecial: null,
        language: "en",
      };
      const result = await applyGate(extracted, undefined, deps);
      expect(result.slots.from?.code).toBe("BDTS");
      expect(result.slots.from?.confidence).toBe(1);
      expect(result.slots.from?.candidates).toEqual(["BDTS"]);
    });

    it("'Xanadu' stays unresolved", async () => {
      const extracted: Extraction = {
        from: "Xanadu",
        to: "ADI",
        classCode: "SL",
        passengers: 1,
        quota: null,
        dateText: null,
        departAfter: null,
        departBefore: null,
        avoidSpecial: null,
        language: "en",
      };
      const result = await applyGate(extracted, undefined, deps);
      expect(result.slots.from?.code).toBeUndefined();
      expect(result.slots.missing).toContain("from");
    });
  });
});
