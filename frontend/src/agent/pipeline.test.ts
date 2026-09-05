import { beforeEach, describe, expect, it, vi } from "vitest";
import { createUIMessageStream, readUIMessageStream, simulateReadableStream, type UIMessageStreamWriterWithOutcome } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { t } from "@/i18n";
import { checkTurnRateLimit, runTurn } from "./pipeline";
import { RateLimited } from "./runtime";
import { RateLimiter } from "./rate-limit";
import { MemorySessionStore } from "./session-store";
import { journeyDate } from "./journey-date";
import type { PlanProposal } from "./schemas";
import { isNoticePart, isSlotsPart, isSuggestionsPart, isTextPart, isToolPart, type PlannerPart, type PlannerUIMessage } from "./stream-parts";
import { _resetPlannerToolState } from "./tools";

const NOW = Date.parse("2026-09-03T10:00:00+05:30");

const USAGE = {
  inputTokens: { total: 20, noCache: 20, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 30, text: 30, reasoning: undefined },
};

function userMessage(text: string): PlannerUIMessage {
  return { id: "u1", role: "user", parts: [{ type: "text", text, state: "done" }] };
}

function modelReturningText(text: string): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "t1" },
          { type: "text-delta", id: "t1", delta: text },
          { type: "text-end", id: "t1" },
          { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage: USAGE },
        ],
      }),
    }),
  });
}

function modelReturningToolCall(name: string, inputObj: unknown): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          {
            type: "tool-call",
            toolCallId: "call-1",
            toolName: name,
            input: JSON.stringify(inputObj),
          },
          { type: "finish", finishReason: { unified: "tool-calls", raw: undefined }, usage: USAGE },
        ],
      }),
    }),
  });
}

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

const mockBackendTrain = {
  id: "12902",
  number: "12902",
  name: "Gujarat Mail",
  from: "Ahmedabad Junction",
  to: "Mumbai Central",
  fromCode: "ADI",
  toCode: "BCT",
  departure: "22:00",
  arrival: "06:45",
  durationMin: 525,
  category: "superfast",
  isSpecial: false,
  demand: { planned: 48, seats: 70 },
  classes: [
    {
      code: "SL",
      label: "Sleeper",
      fare: 254,
      tatkalCharge: 100,
      availability: [{ date: journeyDate(NOW), state: "AVL", value: "AVL 12", confirmChance: 92 }],
    },
  ],
  reliability: { avgDelayMin: 18, onTimePct: 84 },
};

function searchChainFetch(trains: unknown[]): typeof fetch {
  const impl = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url.includes("/api/stations?")) {
      const q = new URL(url).searchParams.get("q")?.toLowerCase() ?? "";
      if (q.includes("ahmedabad") || q.includes("adi")) {
        return new Response(
          JSON.stringify({
            stations: [
              {
                code: "ADI",
                name: "Ahmedabad Junction",
                nameHi: "अहमदाबाद जंक्शन",
                nameGu: "અમદાવાદ જંકશન",
                city: "Ahmedabad",
                aliases: ["Ahmedabad", "ADI", "અમદાવાદ", "अहमदाबाद"],
              },
            ],
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      if (q.includes("mumbai") || q.includes("bct")) {
        return new Response(
          JSON.stringify({
            stations: [
              {
                code: "BCT",
                name: "Mumbai Central",
                nameHi: "मुंबई सेंट्रल",
                nameGu: "મુંબઈ સેન્ટ્રલ",
                city: "Mumbai",
                aliases: ["Mumbai", "BCT", "Bombay", "મુંબઈ", "मुंबई"],
              },
            ],
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      if (q.includes("delhi") || q.includes("ndls")) {
        return new Response(
          JSON.stringify({
            stations: [
              {
                code: "NDLS",
                name: "New Delhi",
                nameHi: "नई दिल्ली",
                nameGu: "નવી દિલ્હી",
                city: "Delhi",
                aliases: ["New Delhi", "NDLS", "Delhi", "Dilli", "नई दिल्ली", "નવી દિલ્હી"],
              },
            ],
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      if (q.includes("patna") || q.includes("pnbe")) {
        return new Response(
          JSON.stringify({
            stations: [
              {
                code: "PNBE",
                name: "Patna Junction",
                nameHi: "पटना जंक्शन",
                nameGu: "પટના જંકશન",
                city: "Patna",
                aliases: ["Patna", "PNBE", "पटना", "પટના"],
              },
            ],
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      return new Response(JSON.stringify({ stations: [] }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url.includes("/api/trains?")) {
      return new Response(JSON.stringify({ trains }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.includes("/reliability")) {
      return new Response(
        JSON.stringify({
          trainNumber: "12902",
          category: "superfast",
          isSpecial: false,
          avgDelayMin: 18,
          p90DelayMin: 35,
          onTimePct30d: 84,
          seasonalRisk: { fogDecJan: 0.1, monsoonJunSep: 0.2, festivalOctNov: 0.15 },
          sampleDays: 90,
          asOf: "2026-09-03",
          source: "synthetic-v1",
          illustrative: true,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/confirmation")) {
      return new Response(
        JSON.stringify({ state: "AVL", probability: 0.92, confidence: "high", basis: { seatsLeft: 12 } }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/api/window")) {
      return new Response(
        JSON.stringify({
          opensAt: Date.parse("2026-09-03T10:00:00+05:30"),
          closesAt: Date.parse("2026-09-04T22:00:00+05:30"),
          state: "open",
          rule: "Tatkal opens at 10:00 IST one day before departure.",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    // Direct narration fetch endpoint
    if (url.includes("api.sarvam.ai") || url.includes("/chat/completions")) {
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "Gujarat Mail (12902) is the best option." }, finish_reason: "stop" }],
          usage: { prompt_tokens: 10, completion_tokens: 20 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response("Not found", { status: 404 });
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
  beforeEach(() => {
    _resetPlannerToolState();
  });

  it("chat path: metadata → text → suggestions (no data-slots, no search tools)", async () => {
    const model = modelReturningText("Hello! Tatkal booking opens at 10:00 IST one day before travel.");
    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("en");

    const final = await runAndCollect((writer) =>
      runTurn(
        {
          session,
          messages: [userMessage("Tatkal tips for tomorrow")],
          language: "en",
          now: NOW,
          ip: "1.1.1.1",
          deps: { model, sessionStore, skipRateLimit: true },
        },
        writer,
      ),
    );

    const parts = final!.parts;
    // 1. metadata
    expect(final!.metadata).toBeDefined();
    expect(final!.metadata?.sessionId).toBe(session.id);
    // 2. text part exists and is before suggestions
    const textIdx = parts.findIndex(isTextPart);
    expect(textIdx).toBe(0);
    expect(parts.find(isTextPart)?.text).toContain("Tatkal booking opens at 10:00 IST");
    // 3. suggestions part is after text
    const suggestionsIdx = parts.findIndex(isSuggestionsPart);
    expect(suggestionsIdx).toBeGreaterThan(textIdx);

    // No data-slots on chat-only turns
    expect(parts.some(isSlotsPart)).toBe(false);
    // No tool calls
    expect(parts.some(isToolPart)).toBe(false);

    // Persisted in session
    const persisted = await sessionStore.get(session.id);
    expect(persisted?.turns).toHaveLength(2); // user + assistant
    expect(persisted?.turns[1].role).toBe("assistant");
    expect(persisted?.turns[1].text).toContain("Tatkal booking opens at 10:00 IST");
  });

  it("ask path: metadata → tool-plan_trains → data-slots → data-status asking → text (zero search tools)", async () => {
    const model = modelReturningToolCall("plan_trains", { from: "Delhi", to: "Mumbai" });
    const fetchImpl = stationsFetch({
      delhi: [{ code: "NDLS", name: "New Delhi", city: "Delhi" }],
      mumbai: [{ code: "BCT", name: "Mumbai Central", city: "Mumbai" }],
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

    const parts = final!.parts;

    expect(final!.metadata).toBeDefined();
    const planTrainsIdx = parts.findIndex((p) => p.type === "tool-plan_trains");
    const slotsIdx = parts.findIndex(isSlotsPart);
    const statusAskingIdx = parts.findIndex((p) => p.type === "data-status" && (p as { data: { phase: string } }).data.phase === "asking");
    const textIdx = parts.findIndex(isTextPart);
    const suggestionsIdx = parts.findIndex(isSuggestionsPart);

    expect(planTrainsIdx).toBe(0);
    expect(slotsIdx).toBeGreaterThan(planTrainsIdx);
    expect(statusAskingIdx).toBeGreaterThan(slotsIdx);
    expect(textIdx).toBeGreaterThan(statusAskingIdx);
    expect(suggestionsIdx).toBeGreaterThan(textIdx);

    const planTrainsPart = parts[planTrainsIdx] as Extract<PlannerPart, { type: "tool-plan_trains"; state: "output-available" }>;
    expect(planTrainsPart.state).toBe("output-available");
    expect(planTrainsPart.output.status).toBe("asking");

    // Text asks for 'from'
    const textPart = parts[textIdx] as Extract<PlannerPart, { type: "text" }>;
    expect(textPart.text).toBe(t("hi", "ask.from.latin"));

    // Zero search tools called
    const searchToolParts = parts.filter((p) => p.type.startsWith("tool-") && p.type !== "tool-plan_trains");
    expect(searchToolParts).toHaveLength(0);

    const slotsPart = parts.find(isSlotsPart);
    expect(slotsPart?.data.missing).toEqual(["from"]);
  });

  it("search path: metadata → tool-plan_trains → data-slots → data-status searching → tool parts → data-status found → text → suggestions", async () => {
    const model = modelReturningToolCall("plan_trains", {
      from: "Ahmedabad",
      to: "Mumbai",
      classCode: "SL",
    });
    const fetchImpl = searchChainFetch([mockBackendTrain]);

    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("en");

    const final = await runAndCollect((writer) =>
      runTurn(
        {
          session,
          messages: [userMessage("Show me trains from Ahmedabad to Mumbai sleeper tomorrow")],
          language: "en",
          now: NOW,
          ip: "1.1.1.1",
          deps: { model, fetchImpl, sessionStore, skipRateLimit: true },
        },
        writer,
      ),
    );

    const parts = final!.parts;

    expect(final!.metadata).toBeDefined();
    const planTrainsIdx = parts.findIndex((p) => p.type === "tool-plan_trains");
    const slotsIdx = parts.findIndex(isSlotsPart);
    const statusSearchingIdx = parts.findIndex((p) => p.type === "data-status" && (p as { data: { phase: string } }).data.phase === "searching");
    const searchTrainsIdx = parts.findIndex((p) => p.type === "tool-search_trains");
    const proposePlanIdx = parts.findIndex((p) => p.type === "tool-propose_plan");
    const statusFoundIdx = parts.findIndex((p) => p.type === "data-status" && (p as { data: { phase: string } }).data.phase === "found");
    const textIdx = parts.findIndex(isTextPart);
    const suggestionsIdx = parts.findIndex(isSuggestionsPart);

    expect(planTrainsIdx).toBe(0);
    expect(slotsIdx).toBeGreaterThan(planTrainsIdx);
    expect(statusSearchingIdx).toBeGreaterThan(slotsIdx);
    expect(searchTrainsIdx).toBeGreaterThan(statusSearchingIdx);
    expect(proposePlanIdx).toBeGreaterThan(searchTrainsIdx);
    expect(statusFoundIdx).toBeGreaterThan(proposePlanIdx);
    expect(textIdx).toBeGreaterThan(statusFoundIdx);
    expect(suggestionsIdx).toBeGreaterThan(textIdx);

    const proposePart = parts[proposePlanIdx] as Extract<PlannerPart, { type: "tool-propose_plan" }>;
    expect(proposePart.state).toBe("output-available");
    const proposal = proposePart.output as PlanProposal;
    expect(proposal.status).toBe("found");
    expect(proposal.candidates).toHaveLength(1);

    // Context is updated in sessionStore
    const persisted = await sessionStore.get(session.id);
    expect(persisted?.context).toBeDefined();
    expect(persisted!.context!.slots!.from?.code).toBe("ADI");
    expect(persisted!.context!.slots!.to?.code).toBe("BCT");
    expect(persisted!.context!.digest!.candidates).toHaveLength(1);
    expect(persisted?.turns).toHaveLength(2);
    expect(persisted?.turns[1].role).toBe("assistant");
    expect(persisted?.turns[1].text).toContain("12902");
  });

  it("handles other-day mention by including note.otherDay notice before asking or searching", async () => {
    const model = modelReturningToolCall("plan_trains", {
      from: "Ahmedabad",
      to: "Mumbai",
      dateText: "agle somvar",
    });
    const fetchImpl = searchChainFetch([mockBackendTrain]);

    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("hi");

    const final = await runAndCollect((writer) =>
      runTurn(
        {
          session,
          messages: [userMessage("agle somvar Ahmedabad se Mumbai jana hai")],
          language: "hi",
          now: NOW,
          ip: "1.1.1.1",
          deps: { model, fetchImpl, sessionStore, skipRateLimit: true },
        },
        writer,
      ),
    );

    const noticePart = final!.parts.find(isNoticePart);
    expect(noticePart?.data.key).toBe("note.otherDay");
  });

  it("other-day date does not leak into tool parts for 'agle somvar Delhi se Patna'", async () => {
    const model = modelReturningToolCall("plan_trains", {
      from: "Delhi",
      to: "Patna",
      dateText: "agle somvar",
    });
    const fetchImpl = searchChainFetch([mockBackendTrain]);

    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("hi");

    const final = await runAndCollect((writer) =>
      runTurn(
        {
          session,
          messages: [userMessage("agle somvar Delhi se Patna")],
          language: "hi",
          now: NOW,
          ip: "1.1.1.1",
          deps: { model, fetchImpl, sessionStore, skipRateLimit: true },
        },
        writer,
      ),
    );

    const parts = final!.parts;
    const toolParts = parts.filter(isToolPart);
    expect(toolParts.length).toBeGreaterThan(0);

    // No tool part input or output contains the requested other-day date "2026-09-07"
    for (const toolPart of toolParts) {
      const serialized = JSON.stringify(toolPart);
      expect(serialized).not.toContain("2026-09-07");
    }

    // data-slots DOES carry the requested date
    const slotsPart = parts.find(isSlotsPart);
    expect(slotsPart).toBeDefined();
    expect(slotsPart!.data.date.requested).toBeDefined();
    expect(slotsPart!.data.date.requested?.iso).toBe("2026-09-07");
  });

  it("unknown station path: emits not_found status and unknownStation text without running search tools", async () => {
    const model = modelReturningToolCall("plan_trains", {
      from: "New Delhi",
      to: "हावड़ा",
    });
    const fetchImpl = searchChainFetch([]);

    const sessionStore = new MemorySessionStore();
    const session = await sessionStore.create("hi");

    const final = await runAndCollect((writer) =>
      runTurn(
        {
          session,
          messages: [userMessage("नई दिल्ली से हावड़ा कल थ्री एसी में टिकट चाहिए")],
          language: "hi",
          now: NOW,
          ip: "1.1.1.1",
          deps: { model, fetchImpl, sessionStore, skipRateLimit: true },
        },
        writer,
      ),
    );

    const parts = final!.parts;
    const statusPart = parts.find((p) => p.type === "data-status" && (p as { data: { phase: string } }).data.phase === "not_found");
    expect(statusPart).toBeDefined();

    const planTrainsPart = parts.find((p) => p.type === "tool-plan_trains") as Extract<PlannerPart, { type: "tool-plan_trains"; state: "output-available" }>;
    expect(planTrainsPart.output.status).toBe("not_found");

    const searchTools = parts.filter((p) => p.type.startsWith("tool-") && p.type !== "tool-plan_trains");
    expect(searchTools).toHaveLength(0);

    const slotsPart = parts.find(isSlotsPart);
    expect(slotsPart?.data.missing).toEqual([]);
    expect(slotsPart?.data.to?.query).toBe("हावड़ा");

    const textPart = parts.find(isTextPart);
    expect(textPart?.text).toContain("हावड़ा");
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
