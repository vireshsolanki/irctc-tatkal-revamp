import { describe, expect, it } from "vitest";
import { createUIMessageStream, readUIMessageStream } from "ai";
import { mockScenarioFor, writeFixtureParts } from "./mock-stream";
import type { PlannerUIMessage } from "./stream-parts";

async function collectFinalMessage(scenario: Parameters<typeof writeFixtureParts>[1]): Promise<PlannerUIMessage | undefined> {
  const stream = createUIMessageStream<PlannerUIMessage>({
    execute: ({ writer }) => writeFixtureParts(writer, scenario, "hi", 0),
  });

  let final: PlannerUIMessage | undefined;
  for await (const message of readUIMessageStream<PlannerUIMessage>({ stream })) {
    final = message;
  }
  return final;
}

describe("mockScenarioFor", () => {
  it("picks not-found for a Surat -> Patna route", () => {
    expect(mockScenarioFor("Find sleeper train from Surat to Patna tomorrow")).toBe("not-found");
    expect(mockScenarioFor("कल सूरत से पटना स्लीपर ट्रेन खोजें")).toBe("not-found");
  });

  it("picks greeting for greeting words", () => {
    expect(mockScenarioFor("hi")).toBe("greeting");
    expect(mockScenarioFor("नमस्ते")).toBe("greeting");
  });

  it("picks chat for question words", () => {
    expect(mockScenarioFor("How does Tatkal work?")).toBe("chat");
    expect(mockScenarioFor("तत्काल कैसे काम करता है?")).toBe("chat");
  });

  it("picks other-day when another day is mentioned", () => {
    expect(mockScenarioFor("agle somvar Ahmedabad se Mumbai sleeper")).toBe("other-day");
  });

  it("picks needs-slot when the origin is missing", () => {
    expect(mockScenarioFor("Mumbai jaana hai")).toBe("needs-slot");
  });

  it("falls back to results once an origin is present", () => {
    expect(mockScenarioFor("Ahmedabad se Mumbai sleeper")).toBe("results");
  });

  it("treats a resolved previous origin as present even without 'se'/'from'", () => {
    expect(
      mockScenarioFor("Mumbai sleeper please", {
        from: { query: "Ahmedabad", code: "ADI", confidence: 1 },
        date: { iso: "2026-09-05", label: "Tomorrow", locked: true },
        passengers: 1,
        quota: "TQ",
        missing: [],
      }),
    ).toBe("results");
  });
});

describe("writeFixtureParts", () => {
  it("streams a needs-slot scenario: data-slots with missing from/classCode, zero tool parts, status, text, suggestions", async () => {
    const message = await collectFinalMessage("needs-slot");
    expect(message).toBeDefined();

    const slotsPart = message!.parts.find((p) => p.type === "data-slots");
    expect(slotsPart).toBeDefined();
    expect((slotsPart as { data: { missing: string[] } }).data.missing).toEqual(["from", "classCode"]);

    const toolParts = message!.parts.filter((p) => p.type.startsWith("tool-"));
    expect(toolParts).toHaveLength(0);

    const statusPart = message!.parts.find((p) => p.type === "data-status");
    expect(statusPart).toBeDefined();

    const textParts = message!.parts.filter((p) => p.type === "text");
    expect(textParts).toHaveLength(1);
    expect((textParts[0] as { text: string }).text).toBe("कहाँ से चलना है?");

    const suggestionsPart = message!.parts.find((p) => p.type === "data-suggestions");
    expect(suggestionsPart).toBeDefined();
  });

  it("streams the full results scenario with tool parts, status, closing text, and suggestions", async () => {
    const message = await collectFinalMessage("results");
    expect(message).toBeDefined();

    const toolParts = message!.parts.filter((p) => p.type.startsWith("tool-"));
    expect(toolParts.length).toBeGreaterThan(0);

    const proposePart = message!.parts.find((p) => p.type === "tool-propose_plan");
    expect(proposePart).toBeDefined();
    expect((proposePart as { state: string }).state).toBe("output-available");

    const statusParts = message!.parts.filter((p) => p.type === "data-status");
    expect(statusParts.length).toBeGreaterThan(0);

    const textParts = message!.parts.filter((p) => p.type === "text");
    expect(textParts).toHaveLength(1);

    const suggestionsPart = message!.parts.find((p) => p.type === "data-suggestions");
    expect(suggestionsPart).toBeDefined();
  });
});
