import { describe, expect, it } from "vitest";
import { resolveMentionedDate } from "./dates";

describe("dates resolver", () => {
  // 2026-09-03 is a Thursday in Asia/Kolkata
  const nowThursday = Date.parse("2026-09-03T10:00:00+05:30");

  it("resolves English relative dates", () => {
    expect(resolveMentionedDate("today please", nowThursday)?.iso).toBe("2026-09-03");
    expect(resolveMentionedDate("tomorrow morning", nowThursday)?.iso).toBe("2026-09-04");
    expect(resolveMentionedDate("day after tomorrow", nowThursday)?.iso).toBe("2026-09-05");
    expect(resolveMentionedDate("day after", nowThursday)?.iso).toBe("2026-09-05");
  });

  it("resolves Hindi relative dates in Latin and Devanagari", () => {
    // aaj / आज
    expect(resolveMentionedDate("aaj jaana hai", nowThursday)?.iso).toBe("2026-09-03");
    expect(resolveMentionedDate("आज जाना है", nowThursday)?.iso).toBe("2026-09-03");

    // kal / कल (+1)
    expect(resolveMentionedDate("kal subah", nowThursday)?.iso).toBe("2026-09-04");
    expect(resolveMentionedDate("कल सुबह", nowThursday)?.iso).toBe("2026-09-04");

    // parso / परसों (+2)
    expect(resolveMentionedDate("parso nikalna hai", nowThursday)?.iso).toBe("2026-09-05");
    expect(resolveMentionedDate("परसों निकलना है", nowThursday)?.iso).toBe("2026-09-05");

    // narso / नरसों (+3)
    expect(resolveMentionedDate("narso", nowThursday)?.iso).toBe("2026-09-06");
    expect(resolveMentionedDate("नरसों", nowThursday)?.iso).toBe("2026-09-06");
  });

  it("resolves Gujarati relative dates in Latin and Gujarati script", () => {
    // aaje / આજે
    expect(resolveMentionedDate("aaje javu che", nowThursday)?.iso).toBe("2026-09-03");
    expect(resolveMentionedDate("આજે જવું છે", nowThursday)?.iso).toBe("2026-09-03");

    // kale / કાલે (+1)
    expect(resolveMentionedDate("kale", nowThursday)?.iso).toBe("2026-09-04");
    expect(resolveMentionedDate("કાલે", nowThursday)?.iso).toBe("2026-09-04");

    // parme / પરમે (+2)
    expect(resolveMentionedDate("parme javu che", nowThursday)?.iso).toBe("2026-09-05");
    expect(resolveMentionedDate("પરમે જવું છે", nowThursday)?.iso).toBe("2026-09-05");
  });

  it("resolves weekdays and relative weekdays", () => {
    // Thursday (2026-09-03) + this Friday -> Friday (2026-09-04)
    expect(resolveMentionedDate("this Friday", nowThursday)?.iso).toBe("2026-09-04");
    expect(resolveMentionedDate("is shukravar", nowThursday)?.iso).toBe("2026-09-04");
    expect(resolveMentionedDate("इस शुक्रवार", nowThursday)?.iso).toBe("2026-09-04");
    expect(resolveMentionedDate("aa shukravaar", nowThursday)?.iso).toBe("2026-09-04");
    expect(resolveMentionedDate("આ શુક્રવાર", nowThursday)?.iso).toBe("2026-09-04");

    // Thursday (2026-09-03) + next Monday -> Monday (2026-09-07)
    expect(resolveMentionedDate("next Monday", nowThursday)?.iso).toBe("2026-09-07");
    expect(resolveMentionedDate("agle somvar Delhi se Patna", nowThursday)?.iso).toBe("2026-09-07");
    expect(resolveMentionedDate("अगले सोमवार", nowThursday)?.iso).toBe("2026-09-07");
    expect(resolveMentionedDate("aavta somvar", nowThursday)?.iso).toBe("2026-09-07");
    expect(resolveMentionedDate("આવતા સોમવાર", nowThursday)?.iso).toBe("2026-09-07");
  });

  it("resolves explicit calendar dates", () => {
    expect(resolveMentionedDate("5 Sep", nowThursday)?.iso).toBe("2026-09-05");
    expect(resolveMentionedDate("5th September", nowThursday)?.iso).toBe("2026-09-05");
    expect(resolveMentionedDate("15th November", nowThursday)?.iso).toBe("2026-11-15");
    expect(resolveMentionedDate("October 20", nowThursday)?.iso).toBe("2026-10-20");
  });

  it("resolves festival dates", () => {
    expect(resolveMentionedDate("diwali par train", nowThursday)?.iso).toBe("2026-11-08");
    expect(resolveMentionedDate("छठ पूजा", nowThursday)?.iso).toBe("2026-11-15");
    expect(resolveMentionedDate("होली", nowThursday)?.iso).toBe("2026-03-04");
  });

  it("returns null when no date is mentioned", () => {
    expect(resolveMentionedDate("Mumbai jaana hai", nowThursday)).toBeNull();
    expect(resolveMentionedDate("Delhi se Patna, sleeper, 3 log", nowThursday)).toBeNull();
    expect(resolveMentionedDate("", nowThursday)).toBeNull();
  });
});
