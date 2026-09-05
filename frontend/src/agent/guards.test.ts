import { describe, expect, it } from "vitest";
import { applyGate, mentionedByUser } from "./guards";
import { resolveStation } from "./testing/stations";
import type { PlanRequest, StationHit } from "./schemas";

// A strict station directory used only for the postposition/misspelling tests below.
// Deliberately narrower than ./testing/stations: matches a query only if it equals or is a
// prefix of a known name/city/alias (mirrors the real backend's "exact/prefix/alias, no
// fuzzy" contract) — no substring-anywhere matching, and no pre-baked misspelling aliases
// like "Ahmdabad"/"Banglore", so a hit here can only come through normalizeStationQuery.
const STRICT_STATIONS: StationHit[] = [
  { code: "ADI", name: "Ahmedabad Junction", city: "Ahmedabad", aliases: ["Ahmedabad", "અમદાવાદ"] },
  {
    code: "SBC",
    name: "KSR Bengaluru",
    city: "Bengaluru",
    aliases: ["Bengaluru", "Bangalore", "બેંગલુરુ"],
  },
  { code: "BCT", name: "Mumbai Central", city: "Mumbai", aliases: ["Mumbai", "Mumbai Central", "Bombay"] },
];

async function strictResolveStation(query: string): Promise<StationHit[]> {
  if (!query || !query.trim()) return [];
  const q = query.trim().toLowerCase();
  return STRICT_STATIONS.filter((s) => {
    const names = [s.name, s.city, ...(s.aliases ?? [])]
      .filter((n): n is string => Boolean(n))
      .map((n) => n.toLowerCase());
    return names.some((n) => n === q || n.startsWith(q));
  });
}

describe("guards - slot gate", () => {
  const now = Date.parse("2026-09-03T10:00:00+05:30");
  const deps = {
    now,
    language: "hi" as const,
    resolveStation,
    userTexts: ["delhi se patna jana hai"],
  };

  it("'Mumbai jaana hai' (from missing) → action ask, questionKey ask.from, no code invented", async () => {
    const request: Partial<PlanRequest> = {
      to: "Mumbai",
    };

    const result = await applyGate(request, undefined, {
      ...deps,
      userTexts: ["Mumbai jaana hai"],
    });

    expect(result.action).toBe("ask");
    expect(result.questionKey).toBe("ask.from");
    expect(result.slots.from).toBeUndefined();
    expect(result.slots.to?.code).toBeDefined(); // Mumbai resolved to a station
    expect(result.slots.missing).toEqual(["from"]);
  });

  it("'Delhi se Patna, sleeper, 3 log' → immediately ready to search (never confirm) with codes resolved", async () => {
    const request: PlanRequest = {
      from: "Delhi",
      to: "Patna",
      classCode: "SL",
      passengers: 3,
    };

    const result = await applyGate(request, undefined, {
      ...deps,
      userTexts: ["Delhi se Patna, sleeper, 3 log"],
    });

    expect(result.action).toBe("search");
    expect(result.slots.from?.code).toBe("NDLS");
    expect(result.slots.to?.code).toBe("PNBE");
    expect(result.slots.classCode).toBe("SL");
    expect(result.slots.passengers).toBe(3);
    expect(result.slots.missing).toEqual([]);
    expect(result.stations.from?.code).toBe("NDLS");
    expect(result.stations.to?.code).toBe("PNBE");
  });

  it("class absent is not missing → ready to search", async () => {
    const request: PlanRequest = {
      from: "Delhi",
      to: "Patna",
    };

    const result = await applyGate(request, undefined, {
      ...deps,
      userTexts: ["Delhi se Patna"],
    });

    expect(result.action).toBe("search");
    expect(result.slots.classCode).toBeUndefined();
    expect(result.slots.missing).toEqual([]);
  });

  it("'agle somvar Delhi se Patna' → date stays tomorrow, date.requested set, noteKey note.otherDay, ready to search", async () => {
    const request: PlanRequest = {
      from: "Delhi",
      to: "Patna",
      dateText: "agle somvar",
    };

    const result = await applyGate(request, undefined, {
      ...deps,
      userTexts: ["agle somvar Delhi se Patna"],
    });

    // Tomorrow is 2026-09-04
    expect(result.slots.date.iso).toBe("2026-09-04");
    expect(result.slots.date.locked).toBe(true);

    // Requested is set to Monday 2026-09-07
    expect(result.slots.date.requested).toBeDefined();
    expect(result.slots.date.requested?.text).toContain("agle somvar");
    expect(result.slots.date.requested?.iso).toBe("2026-09-07");

    // noteKey is set
    expect(result.noteKey).toBe("note.otherDay");
    expect(result.action).toBe("search");
    expect(result.slots.missing).toEqual([]);
  });

  it("clamps >4 passengers to 4 and <1 to 1", async () => {
    const requestOver: PlanRequest = {
      from: "NDLS",
      to: "PNBE",
      classCode: "3A",
      passengers: 8,
    };
    const resultOver = await applyGate(requestOver, undefined, {
      ...deps,
      language: "en",
      userTexts: ["NDLS to PNBE 8 passengers"],
    });
    expect(resultOver.slots.passengers).toBe(4);

    const requestUnder: PlanRequest = {
      ...requestOver,
      passengers: 0,
    };
    const resultUnder = await applyGate(requestUnder, undefined, {
      ...deps,
      language: "en",
      userTexts: ["NDLS to PNBE 0 passengers"],
    });
    expect(resultUnder.slots.passengers).toBe(1);
  });

  it("never invents a station code for an unmatched query, returns unknown_station", async () => {
    const request: PlanRequest = {
      from: "xyzunknownplace",
      to: "PNBE",
      classCode: "SL",
    };
    const result = await applyGate(request, undefined, {
      ...deps,
      language: "en",
      userTexts: ["from xyzunknownplace to PNBE"],
    });
    expect(result.slots.from?.code).toBeUndefined();
    expect(result.slots.from?.confidence).toBe(0);
    expect(result.slots.missing).not.toContain("from");
    expect(result.action).toBe("unknown_station");
    expect(result.unknown).toContain("from");
  });

  it("marks unmentioned station as missing and asks", async () => {
    const request: Partial<PlanRequest> = {
      to: "PNBE",
      classCode: "SL",
    };
    const result = await applyGate(request, undefined, {
      ...deps,
      language: "en",
      userTexts: ["to PNBE"],
    });
    expect(result.slots.missing).toContain("from");
    expect(result.action).toBe("ask");
    expect(result.questionKey).toBe("ask.from");
  });

  describe("mentionedByUser", () => {
    const delhiHit: StationHit = {
      code: "NDLS",
      name: "New Delhi",
      nameHi: "नई दिल्ली",
      aliases: ["दिल्ली", "delhi", "dilli"],
      city: "Delhi",
    };
    const prayagrajHit: StationHit = {
      code: "ALD",
      name: "Prayagraj Junction",
      city: "Prayagraj",
      aliases: ["Allahabad", "Prayag"],
    };
    const ahmedabadHit: StationHit = {
      code: "ADI",
      name: "Ahmedabad Junction",
      city: "Ahmedabad",
      aliases: ["Ahmedabad", "Ahmdabad", "અમદાવાદ"],
    };

    it('user "Mumbai jaana hai" + from "Delhi" → false (missing from)', () => {
      expect(mentionedByUser("Delhi", [delhiHit], ["Mumbai jaana hai"])).toBe(false);
    });

    it('user "दिल्ली से पटना" + from "New Delhi" with hit aliases containing "दिल्ली" → true', () => {
      expect(mentionedByUser("New Delhi", [delhiHit], ["दिल्ली से पटना"])).toBe(true);
    });

    it('user "delhi-prayagraj" + to "Prayagraj" → true', () => {
      expect(mentionedByUser("Prayagraj", [prayagrajHit], ["delhi-prayagraj"])).toBe(true);
    });

    it('user "અમદાવાદથી મુંબઈ કાલે" + from "Ahmedabad" (hit aliases include "અમદાવાદ") → true', () => {
      expect(mentionedByUser("Ahmedabad", [ahmedabadHit], ["અમદાવાદથી મુંબઈ કાલે"])).toBe(true);
    });

    it('user "Ahmdabad se Bombay" + from "Ahmedabad" → true', () => {
      expect(mentionedByUser("Ahmedabad", [ahmedabadHit], ["Ahmdabad se Bombay"])).toBe(true);
    });

    it('user "Mumbai jaana hai" + from "Delhi" → still false', () => {
      expect(mentionedByUser("Delhi", [delhiHit], ["Mumbai jaana hai"])).toBe(false);
    });
  });

  describe("station resolution order", () => {
    it("'Mumbai' → BCT with candidates", async () => {
      const request: PlanRequest = {
        from: "Mumbai",
        to: "PNBE",
      };
      const result = await applyGate(request, undefined, {
        ...deps,
        userTexts: ["Mumbai to PNBE"],
      });
      expect(result.slots.from?.code).toBe("BCT");
      expect(result.slots.from?.confidence).toBe(0.9);
      expect(result.slots.from?.candidates).toBeDefined();
      expect(result.slots.from?.candidates?.length).toBeGreaterThan(0);
      expect(result.slots.from?.candidates).not.toContain("BCT");
    });

    it("'Bombay' → BCT", async () => {
      const request: PlanRequest = {
        from: "Bombay",
        to: "PNBE",
      };
      const result = await applyGate(request, undefined, {
        ...deps,
        userTexts: ["Bombay to PNBE"],
      });
      expect(result.slots.from?.code).toBe("BCT");
      expect(result.slots.from?.confidence).toBe(0.9);
    });

    it("'मुंबई' → BCT", async () => {
      const request: PlanRequest = {
        from: "मुंबई",
        to: "PNBE",
      };
      const result = await applyGate(request, undefined, {
        ...deps,
        userTexts: ["मुंबई से PNBE"],
      });
      expect(result.slots.from?.code).toBe("BCT");
      expect(result.slots.from?.confidence).toBe(0.9);
    });

    it("'Ahmdabad' → ADI", async () => {
      const request: PlanRequest = {
        from: "Ahmdabad",
        to: "BCT",
      };
      const result = await applyGate(request, undefined, {
        ...deps,
        userTexts: ["Ahmdabad to BCT"],
      });
      expect(result.slots.from?.code).toBe("ADI");
      expect(result.slots.from?.confidence).toBe(0.9);
    });

    it("an exact 'BDTS' stays BDTS", async () => {
      const request: PlanRequest = {
        from: "BDTS",
        to: "ADI",
      };
      const result = await applyGate(request, undefined, {
        ...deps,
        userTexts: ["BDTS to ADI"],
      });
      expect(result.slots.from?.code).toBe("BDTS");
      expect(result.slots.from?.confidence).toBe(1);
      expect(result.slots.from?.candidates).toEqual(["BDTS"]);
    });

    it("'Xanadu' stays unresolved", async () => {
      const request: PlanRequest = {
        from: "Xanadu",
        to: "ADI",
      };
      const result = await applyGate(request, undefined, {
        ...deps,
        userTexts: ["Xanadu to ADI"],
      });
      expect(result.slots.from?.code).toBeUndefined();
      expect(result.slots.missing).not.toContain("from");
      expect(result.action).toBe("unknown_station");
      expect(result.unknown).toContain("from");
    });
  });

  describe("normalizeStationQuery: postpositions and misspellings", () => {
    const strictDeps = { ...deps, resolveStation: strictResolveStation };

    it("'અમદાવાદથી' (Ahmedabad + postposition) → resolves ADI", async () => {
      const request: PlanRequest = { from: "અમદાવાદથી", to: "Mumbai" };
      const result = await applyGate(request, undefined, {
        ...strictDeps,
        language: "gu",
        userTexts: ["અમદાવાદથી Mumbai kale jaVU che"],
      });
      expect(result.slots.from?.code).toBe("ADI");
      expect(result.action).toBe("search");
    });

    it("'બેંગલુરુથી' (Bengaluru + postposition) → resolves SBC", async () => {
      const request: PlanRequest = { from: "બેંગલુરુથી", to: "Mumbai" };
      const result = await applyGate(request, undefined, {
        ...strictDeps,
        language: "gu",
        userTexts: ["બેંગલુરુથી Mumbai jaVU che"],
      });
      expect(result.slots.from?.code).toBe("SBC");
      expect(result.action).toBe("search");
    });

    it("'Ahmdabad' (misspelling, no direct alias) → resolves ADI via prefix probe", async () => {
      const request: PlanRequest = { from: "Ahmdabad", to: "Mumbai" };
      const result = await applyGate(request, undefined, {
        ...strictDeps,
        language: "en",
        userTexts: ["Ahmdabad to Mumbai"],
      });
      expect(result.slots.from?.code).toBe("ADI");
      expect(result.action).toBe("search");
    });

    it("'Banglore' (misspelling) → resolves SBC via prefix probe within edit distance", async () => {
      const request: PlanRequest = { from: "Banglore", to: "Mumbai" };
      const result = await applyGate(request, undefined, {
        ...strictDeps,
        language: "en",
        userTexts: ["Banglore to Mumbai"],
      });
      expect(result.slots.from?.code).toBe("SBC");
      expect(result.action).toBe("search");
    });

    it("'Mumbai' still resolves directly (unaffected by the new candidate logic)", async () => {
      const request: PlanRequest = { from: "Mumbai", to: "Ahmedabad" };
      const result = await applyGate(request, undefined, {
        ...strictDeps,
        language: "en",
        userTexts: ["Mumbai to Ahmedabad"],
      });
      expect(result.slots.from?.code).toBe("BCT");
      expect(result.action).toBe("search");
    });

    it("a nonsense query ('Xyzzy') still fails — too short for the prefix probe, no candidate resolves", async () => {
      const request: PlanRequest = { from: "Xyzzy", to: "Mumbai" };
      const result = await applyGate(request, undefined, {
        ...strictDeps,
        language: "en",
        userTexts: ["Xyzzy to Mumbai"],
      });
      expect(result.slots.from?.code).toBeUndefined();
      expect(result.action).toBe("unknown_station");
      expect(result.unknown).toContain("from");
    });
  });
});
