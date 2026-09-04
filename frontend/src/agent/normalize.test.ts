import { describe, expect, it } from "vitest";
import { emptyExtraction } from "./extraction";
import { normalizeExtraction, normalizeStationQuery } from "./normalize";

describe("normalizeExtraction", () => {
  describe("class synonyms", () => {
    // CC: "chair car"/"cc"/"chair"/"चेयर कार"/"ચેર કાર" → CC
    it("maps CC synonyms correctly", () => {
      const cases = ["chair car", "CC", "chair", "चेयर कार", "ચેર કાર"];
      for (const phrase of cases) {
        const res = normalizeExtraction(emptyExtraction(), `Need ticket in ${phrase}`);
        expect(res.classCode).toBe("CC");
      }
    });

    // 3A: "3 tier ac"/"3ac"/"third ac"/"ac 3"/"3a"/"थ्री एसी"/"तीसरा एसी"/"ત્રીજું એસી"/"3 tier" → 3A
    it("maps 3A synonyms correctly", () => {
      const cases = [
        "3 tier ac",
        "3ac",
        "third ac",
        "ac 3",
        "3a",
        "थ्री एसी",
        "तीसरा एसी",
        "ત્રીજું એસી",
        "3 tier",
      ];
      for (const phrase of cases) {
        const res = normalizeExtraction(emptyExtraction(), `Going in ${phrase} tomorrow`);
        expect(res.classCode).toBe("3A");
      }
    });

    // 2A: "2 tier"/"2ac"/"second ac"/"2a"/"सेकंड एसी" → 2A
    it("maps 2A synonyms correctly", () => {
      const cases = ["2 tier", "2ac", "second ac", "2a", "सेकंड एसी"];
      for (const phrase of cases) {
        const res = normalizeExtraction(emptyExtraction(), `Train in ${phrase} tomorrow`);
        expect(res.classCode).toBe("2A");
      }
    });

    // 1A: "first ac"/"1a"/"1ac" → 1A
    it("maps 1A synonyms correctly", () => {
      const cases = ["first ac", "1a", "1ac"];
      for (const phrase of cases) {
        const res = normalizeExtraction(emptyExtraction(), `Want ${phrase} seat`);
        expect(res.classCode).toBe("1A");
      }
    });

    // SL: "sleeper"/"sl"/"slipar"/"स्लीपर"/"સ્લીપર" → SL
    it("maps SL synonyms correctly", () => {
      const cases = ["sleeper", "sl", "slipar", "स्लीपर", "સ્લીપર"];
      for (const phrase of cases) {
        const res = normalizeExtraction(emptyExtraction(), `Need ${phrase} ticket`);
        expect(res.classCode).toBe("SL");
      }
    });

    // 2S: "second sitting"/"2s" → 2S
    it("maps 2S synonyms correctly", () => {
      const cases = ["second sitting", "2s"];
      for (const phrase of cases) {
        const res = normalizeExtraction(emptyExtraction(), `Need ${phrase} ticket`);
        expect(res.classCode).toBe("2S");
      }
    });

    // EC: "executive" → EC
    it("maps EC synonym correctly", () => {
      const res = normalizeExtraction(emptyExtraction(), "Need executive class ticket");
      expect(res.classCode).toBe("EC");
    });

    // 3E: "economy"/"3e" → 3E
    it("maps 3E synonyms correctly", () => {
      const cases = ["economy", "3e"];
      for (const phrase of cases) {
        const res = normalizeExtraction(emptyExtraction(), `Book ${phrase} class`);
        expect(res.classCode).toBe("3E");
      }
    });

    it("ensures text wins over model classCode when text names a class", () => {
      const raw = { ...emptyExtraction(), classCode: "2S" as const };
      const res = normalizeExtraction(raw, "Looking for chair car train to Chennai tomorrow");
      expect(res.classCode).toBe("CC");
    });

    it("preserves model classCode if text does not name a class", () => {
      const raw = { ...emptyExtraction(), classCode: "3A" as const };
      const res = normalizeExtraction(raw, "Ahmedabad to Mumbai tomorrow");
      expect(res.classCode).toBe("3A");
    });
  });

  describe("passenger words", () => {
    it("extracts passenger counts from text", () => {
      expect(normalizeExtraction(emptyExtraction(), "Ahmedabad se Mumbai kal, 2 log").passengers).toBe(2);
      expect(normalizeExtraction(emptyExtraction(), "दिल्ली से पटना कल, स्लीपर, 3 लोग").passengers).toBe(3);
      expect(normalizeExtraction(emptyExtraction(), "અમદાવાદથી મુંબઈ કાલે, સ્લીપર, 2 જણ").passengers).toBe(2);
      expect(normalizeExtraction(emptyExtraction(), "Need two people tickets to Patna").passengers).toBe(2);
      expect(normalizeExtraction(emptyExtraction(), "Need 2 tickets from Delhi to Patna").passengers).toBe(2);
      expect(normalizeExtraction(emptyExtraction(), "Book 2 seats in 3 tier AC").passengers).toBe(2);
    });
  });

  describe("station punctuation and spelling normalization", () => {
    it("strips trailing punctuation from station strings", () => {
      expect(normalizeStationQuery("Patna,")).toBe("Patna");
      expect(normalizeStationQuery("New Delhi.")).toBe("New Delhi");
      expect(normalizeStationQuery("Mumbai!")).toBe("Mumbai");
      expect(normalizeStationQuery("Chennai?")).toBe("Chennai");
    });

    it("maps common station misspellings", () => {
      expect(normalizeStationQuery("Banglore")).toBe("Bengaluru");
      expect(normalizeStationQuery("Ahmdabad")).toBe("Ahmedabad");
      expect(normalizeStationQuery("Bombay")).toBe("Mumbai");
      expect(normalizeStationQuery("Calcutta")).toBe("Kolkata");
    });

    it("normalizes stations inside normalizeExtraction", () => {
      const raw = {
        ...emptyExtraction(),
        from: "Banglore,",
        to: "Ahmdabad.",
      };
      const res = normalizeExtraction(raw, "Banglore, to Ahmdabad.");
      expect(res.from).toBe("Bengaluru");
      expect(res.to).toBe("Ahmedabad");
    });
  });

  describe("all-null fallback extraction", () => {
    it("extracts stations, class, and dateText from text when model extraction is empty", () => {
      const res = normalizeExtraction(emptyExtraction(), "New Delhi to Patna next Monday in sleeper");
      expect(res.from).toBe("New Delhi");
      expect(res.to).toBe("Patna");
      expect(res.classCode).toBe("SL");
      expect(res.dateText).toBe("next Monday");
    });
  });
});
