import { describe, expect, it } from "vitest";
import { isJourneyDate, journeyDate, journeyLabel } from "./journey-date";

describe("journey-date", () => {
  it("computes tomorrow across IST midnight boundaries", () => {
    // 2026-09-03T23:30+05:30 (before midnight in IST) -> tomorrow is 2026-09-04
    const epoch1 = Date.parse("2026-09-03T23:30:00+05:30");
    expect(journeyDate(epoch1)).toBe("2026-09-04");

    // 2026-09-03T18:35:00Z (= 2026-09-04T00:05:00+05:30, after midnight in IST) -> tomorrow is 2026-09-05
    const epoch2 = Date.parse("2026-09-03T18:35:00Z");
    expect(journeyDate(epoch2)).toBe("2026-09-05");

    // Edge of midnight: 23:59:59 IST
    const epoch3 = Date.parse("2026-09-03T23:59:59+05:30");
    expect(journeyDate(epoch3)).toBe("2026-09-04");

    // Edge of midnight: 00:00:01 IST
    const epoch4 = Date.parse("2026-09-04T00:00:01+05:30");
    expect(journeyDate(epoch4)).toBe("2026-09-05");
  });

  it("handles month and year boundaries correctly", () => {
    // End of February 2026 (non-leap year)
    const feb28 = Date.parse("2026-02-28T12:00:00+05:30");
    expect(journeyDate(feb28)).toBe("2026-03-01");

    // End of year 2026
    const dec31 = Date.parse("2026-12-31T20:00:00+05:30");
    expect(journeyDate(dec31)).toBe("2027-01-01");
  });

  it("formats journeyLabel in English, Hindi, and Gujarati", () => {
    // 2026-09-04 is Friday
    const labelEn = journeyLabel("2026-09-04", "en");
    expect(labelEn).toBe("Tomorrow · Fri 4 Sep");

    const labelHi = journeyLabel("2026-09-04", "hi");
    expect(labelHi).toBe("कल · शुक्र 4 सित");

    const labelGu = journeyLabel("2026-09-04", "gu");
    expect(labelGu).toBe("કાલે · શુક્ર 4 સપ્ટે");
  });

  it("verifies isJourneyDate correctly", () => {
    const epoch = Date.parse("2026-09-03T10:00:00+05:30");
    expect(isJourneyDate("2026-09-04", epoch)).toBe(true);
    expect(isJourneyDate("2026-09-03", epoch)).toBe(false);
    expect(isJourneyDate("2026-09-05", epoch)).toBe(false);
  });
});
