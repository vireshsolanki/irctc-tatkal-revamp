import { describe, expect, it } from "vitest";
import { FESTIVALS_2026, findFestival, getFestivalDate } from "./festivals-2026";

describe("festivals-2026", () => {
  it("defines all six major festivals for 2026", () => {
    const ids = FESTIVALS_2026.map((f) => f.id);
    expect(ids).toContain("diwali");
    expect(ids).toContain("chhath");
    expect(ids).toContain("holi");
    expect(ids).toContain("durga_puja");
    expect(ids).toContain("pongal");
    expect(ids).toContain("eid");
  });

  it("resolves English festival names", () => {
    expect(getFestivalDate("Diwali")).toBe("2026-11-08");
    expect(getFestivalDate("Holi")).toBe("2026-03-04");
    expect(getFestivalDate("Chhath Puja")).toBe("2026-11-15");
    expect(getFestivalDate("Durga Puja")).toBe("2026-10-20");
    expect(getFestivalDate("Pongal")).toBe("2026-01-14");
    expect(getFestivalDate("Eid")).toBe("2026-03-20");
  });

  it("resolves Hindi festival names in Devanagari and Latin", () => {
    expect(getFestivalDate("दिवाली")).toBe("2026-11-08");
    expect(getFestivalDate("दीपावली")).toBe("2026-11-08");
    expect(getFestivalDate("छठ पूजा")).toBe("2026-11-15");
    expect(getFestivalDate("होली")).toBe("2026-03-04");
    expect(getFestivalDate("दशहरा")).toBe("2026-10-20");
    expect(getFestivalDate("eid ul fitr")).toBe("2026-03-20");
  });

  it("resolves Gujarati festival names", () => {
    expect(getFestivalDate("દિવાળી")).toBe("2026-11-08");
    expect(getFestivalDate("હોળી")).toBe("2026-03-04");
    expect(getFestivalDate("ધૂળેટી")).toBe("2026-03-04");
    expect(getFestivalDate("ઉત્તરાયણ")).toBe("2026-01-14");
    expect(getFestivalDate("નવરાત્રી")).toBe("2026-10-20");
  });

  it("handles sentence phrases with festivals", () => {
    const fest = findFestival("diwali par jaana hai");
    expect(fest?.id).toBe("diwali");
    expect(fest?.date).toBe("2026-11-08");
  });

  it("returns undefined for non-festival text", () => {
    expect(findFestival("random text")).toBeUndefined();
    expect(getFestivalDate("random text")).toBeUndefined();
  });
});
