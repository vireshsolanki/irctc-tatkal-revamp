import { describe, expect, it, vi } from "vitest";
import { createUIMessageStream, readUIMessageStream, simulateReadableStream, type UIMessageStreamWriterWithOutcome } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { t } from "@/i18n";
import { checkTurnRateLimit, runTurn } from "./pipeline";
import { RateLimited } from "./runtime";
import { RateLimiter } from "./rate-limit";
import { MemorySessionStore } from "./session-store";
import { journeyDate } from "./journey-date";
import { TOOL_NAMES, type Slots } from "./schemas";
import { isNoticePart, isSlotsPart, isTextPart, isToolPart, type PlannerUIMessage } from "./stream-parts";

// Thursday 3 Sep 2026 10:00 IST — tomorrow is Fri 4 Sep, so "agle somvar" (next
// Monday, 7 Sep) is a genuinely different day and exercises note.otherDay.
const NOW = Date.parse("2026-09-03T10:00:00+05:30");

const USAGE = {
  inputTokens: { total: 20, noCache: 20, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 30, text: 30, reasoning: undefined },
};

function userMessage(text: string): PlannerUIMessage {
  return { id: "u1", role: "user", parts: [{ type: "text", text, state: "done" }] };
}

function modelReturningExtraction(json: unknown): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: JSON.stringify(json) }],
      finishReason: { unified: "stop", raw: undefined },
      usage: USAGE,
      warnings: [],
    }),
  });
}

/** Stubs GET /api/stations?q= against a fixed { queryLowercase: hits } map. */
function stationsFetch(map: Record<string, Array<{ code: string; name: string; city?: string }>>): typeof fetch {
  const impl = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    const q = new URL(url).searchParams.get("q")?.toLowerCase() ?? "";
    const hits = map[q] ?? [];
    return new Response(JSON.stringify({ stations: hits }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  return impl as unknown as typeof fetch;
}

async function runAndCollect(
  execute: (writer: UIMessageStreamWriterWithOutcome<PlannerUIMessage>) => Promise<void>,
): Promise<PlannerUIMessage | undefined> {
  const stream = createUIMessageStream<PlannerUIMessage>({ execute: ({ writer }) => execute(writer) });
  let final: PlannerUIMessage | undefined;
  for await (const message of readUIMessageStream<PlannerUIMessage>({ stream })) {
    final = message;
  }
  return final;
}

describe("runTurn", () => {
  it('"Mumbai jaana hai" asks for the missing origin and class, in Hindi, with zero tool calls', async () => {
    const model = modelReturningExtraction({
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
    });
    const fetchImpl = stationsFetch({
      mumbai: [
        { code: "BCT", name: "Mumbai Central", city: "Mumbai" },
        { code: "CSMT", name: "CSMT", city: "Mumbai" },
      ],
    });

    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("hi");

    const final = await runAndCollect((writer) =>
      runTurn(
        {
          session,
          messages: [userMessage("Mumbai jaana hai")],
          language: "hi",
          now: NOW,
          ip: "1.1.1.1",
          deps: { model, fetchImpl, sessionStore, skipRateLimit: true },
        },
        writer,
      ),
    );

    const slotsPart = final!.parts.find(isSlotsPart);
    expect(slotsPart?.data.missing).toEqual(["from", "classCode"]);

    const textParts = final!.parts.filter(isTextPart);
    expect(textParts).toHaveLength(1);
    expect(textParts[0].text).toBe(t("hi", "ask.from"));

    expect(final!.parts.filter(isToolPart)).toHaveLength(0);

    const persisted = await sessionStore.get(session.id);
    expect(persisted?.turns).toHaveLength(1);
    expect(persisted?.turns[0]?.toolCalls ?? []).toHaveLength(0);
  });

  it('"agle somvar Ahmedabad se Mumbai sleeper" keeps tomorrow\'s date and shows note.otherDay before the read-back', async () => {
    const model = modelReturningExtraction({
      from: "Ahmedabad",
      to: "Mumbai",
      classCode: "SL",
      passengers: null,
      quota: null,
      dateText: "agle somvar",
      departAfter: null,
      departBefore: null,
      avoidSpecial: null,
      language: "hi",
    });
    const fetchImpl = stationsFetch({
      ahmedabad: [{ code: "ADI", name: "Ahmedabad Junction", city: "Ahmedabad" }],
      mumbai: [
        { code: "BCT", name: "Mumbai Central", city: "Mumbai" },
        { code: "CSMT", name: "CSMT", city: "Mumbai" },
      ],
    });

    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("hi");

    const final = await runAndCollect((writer) =>
      runTurn(
        {
          session,
          messages: [userMessage("agle somvar Ahmedabad se Mumbai sleeper")],
          language: "hi",
          now: NOW,
          ip: "1.1.1.1",
          deps: { model, fetchImpl, sessionStore, skipRateLimit: true },
        },
        writer,
      ),
    );

    const slotsPart = final!.parts.find(isSlotsPart);
    expect(slotsPart?.data.missing).toEqual([]);
    expect(slotsPart?.data.date.iso).toBe(journeyDate(NOW));
    expect(slotsPart?.data.date.requested?.iso).not.toBe(journeyDate(NOW));

    const noticePart = final!.parts.find(isNoticePart);
    expect(noticePart?.data.key).toBe("note.otherDay");

    const noticeIndex = final!.parts.indexOf(noticePart!);
    const textIndex = final!.parts.findIndex(isTextPart);
    expect(textIndex).toBeGreaterThan(noticeIndex);
  });

  it("a confirmed turn runs the tool loop with all six tools exposed and persists confirmed slots", async () => {
    const resolvedSlots: Slots = {
      from: { query: "Ahmedabad", code: "ADI", confidence: 1 },
      to: { query: "Mumbai", code: "BCT", confidence: 1 },
      date: { iso: journeyDate(NOW), label: "Tomorrow", locked: true },
      classCode: "SL",
      passengers: 1,
      quota: "TQ",
      missing: [],
      needsConfirm: true,
    };

    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("hi");
    await sessionStore.updateSlots(session.id, resolvedSlots);
    const loadedSession = (await sessionStore.get(session.id))!;

    const model = new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "t1" },
            { type: "text-delta", id: "t1", delta: "ठीक है, खोज रहे हैं।" },
            { type: "text-end", id: "t1" },
            { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: USAGE },
          ],
        }),
      }),
    });

    const final = await runAndCollect((writer) =>
      runTurn(
        {
          session: loadedSession,
          messages: [userMessage("haan")],
          language: "hi",
          now: NOW,
          ip: "1.1.1.1",
          deps: { model, sessionStore, skipRateLimit: true },
        },
        writer,
      ),
    );

    // "haan" is a pure confirm utterance: extraction is skipped entirely.
    expect(model.doGenerateCalls).toHaveLength(0);
    expect(model.doStreamCalls).toHaveLength(1);

    const exposedTools = (model.doStreamCalls[0].tools ?? []).map((tool) => tool.name).sort();
    expect(exposedTools).toEqual([...TOOL_NAMES].sort());

    const slotsPart = final!.parts.find(isSlotsPart);
    expect(slotsPart?.data.needsConfirm).toBe(false);
    expect(slotsPart?.data.missing).toEqual([]);

    const persisted = await sessionStore.get(session.id);
    const lastTurn = persisted!.turns.at(-1)!;
    expect(lastTurn.slots?.missing).toEqual([]);
    expect(lastTurn.slots?.needsConfirm).toBe(false);
    expect(persisted!.slots?.needsConfirm).toBe(false);
  });

  it("rejects with a typed RateLimited error (and never writes) once the session bucket is exhausted", async () => {
    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("en");

    const sessionLimiter = new RateLimiter({ capacity: 1, windowMs: 10 * 60 * 1000 });
    sessionLimiter.allow(session.id); // consume the only token

    const writes: unknown[] = [];
    const writer = {
      write: (part: unknown) => writes.push(part),
      merge: () => {},
      onError: undefined,
    };

    await expect(
      runTurn(
        {
          session,
          messages: [userMessage("hi")],
          language: "en",
          now: NOW,
          ip: "9.9.9.9",
          deps: { sessionStore, sessionLimiter },
        },
        writer,
      ),
    ).rejects.toBeInstanceOf(RateLimited);

    expect(writes).toHaveLength(0);
  });
});

describe("checkTurnRateLimit", () => {
  it("throws RateLimited with a positive retryAfterSec once a bucket is exhausted", () => {
    const sessionLimiter = new RateLimiter({ capacity: 1, windowMs: 10 * 60 * 1000 });
    const ipLimiter = new RateLimiter({ capacity: 100, windowMs: 10 * 60 * 1000 });
    const deps = { sessionLimiter, ipLimiter };

    expect(() => checkTurnRateLimit({ id: "s1" }, "1.2.3.4", deps)).not.toThrow();
    expect(() => checkTurnRateLimit({ id: "s1" }, "1.2.3.4", deps)).toThrow(RateLimited);

    try {
      checkTurnRateLimit({ id: "s1" }, "1.2.3.4", deps);
    } catch (err) {
      expect(err).toBeInstanceOf(RateLimited);
      expect((err as RateLimited).retryAfterSec).toBeGreaterThan(0);
    }
  });
});
