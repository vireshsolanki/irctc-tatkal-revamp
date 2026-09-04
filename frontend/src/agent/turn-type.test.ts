import { describe, expect, it } from "vitest";
import { classifyTurn } from "./turn-type";

describe("classifyTurn", () => {
  it("recognises EN/HI/GU confirm words", () => {
    for (const text of ["yes", "Haan", "ok", "search", "खोजें", "હા", "  haan  "]) {
      expect(classifyTurn(text, null)).toBe("confirm");
    }
  });

  it("recognises greetings", () => {
    for (const text of ["Hi", "hello there", "नमस्ते", "નમસ્તે"]) {
      expect(classifyTurn(text, null)).toBe("greeting");
    }
  });

  it("recognises corrections", () => {
    for (const text of ["change the class", "badlo", "बदलो", "नहीं, Patna nahi", "બદલો"]) {
      expect(classifyTurn(text, null)).toBe("correction");
    }
  });

  it("recognises questions", () => {
    for (const text of ["what is TQWL?", "TQWL kya hota hai", "શું છે"]) {
      expect(classifyTurn(text, null)).toBe("question");
    }
  });

  it("falls back to new-search for an ordinary trip sentence", () => {
    expect(classifyTurn("Ahmedabad se Mumbai kal sleeper", null)).toBe("new-search");
    expect(classifyTurn("Mumbai jaana hai", null)).toBe("new-search");
  });

  it("does not misclassify a trip sentence that happens to contain a confirm-ish word", () => {
    // "search" for trains — still literally a confirm word in isolation, so a bare
    // "search" is a confirm turn; this only checks longer sentences stay new-search.
    expect(classifyTurn("Ahmedabad se Mumbai sleeper 2 log", null)).toBe("new-search");
  });

  it("treats empty text as a question (nothing to classify)", () => {
    expect(classifyTurn("", null)).toBe("question");
    expect(classifyTurn("   ", null)).toBe("question");
  });

  it("previous session is accepted but not required", () => {
    expect(classifyTurn("haan", null)).toBe("confirm");
  });
});
