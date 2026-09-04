import { beforeEach, describe, expect, it, vi } from "vitest";
import { journeyDate } from "./journey-date";
import { DISCLAIMER, type PlanProposal, type Slots } from "./schemas";
import { _resetPlannerToolState, createPlannerTools, type ToolContext, type ToolTrace } from "./tools";

describe("planner tools", () => {
  const TEST_NOW = Date.parse("2026-09-03T10:00:00+05:30");
  const EXPECTED_JOURNEY_DATE = journeyDate(TEST_NOW); // "2026-09-04"
  const EXEC_OPTS = { toolCallId: "call-test", messages: [], context: {} };

  const mockCannedBackendTrain = {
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
        availability: [
          {
            date: EXPECTED_JOURNEY_DATE,
            state: "AVL",
            value: "AVL 12",
            confirmChance: 99,
          },
        ],
      },
    ],
    reliability: {
      avgDelayMin: 18,
      onTimePct: 84,
    },
  };

  beforeEach(() => {
    _resetPlannerToolState();
  });

  it("search_trains request URL contains days=1 and date=<journeyDate(now)> and no other date even with extra key", async () => {
    let capturedUrl = "";
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      capturedUrl = typeof input === "string" ? input : input.toString();
      return new Response(JSON.stringify({ trains: [mockCannedBackendTrain] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const trace: ToolTrace[] = [];
    const ctx: ToolContext = {
      now: TEST_NOW,
      sessionId: "session-123",
      apiBase: "http://backend.local",
      trace,
      fetchImpl: mockFetch as unknown as typeof fetch,
    };

    const tools = createPlannerTools(ctx);

    // Pass input with an extra illegal date key from model. A model can send
    // fields outside the declared Zod input schema; `execute` itself never
    // validates (streamText does that upstream), so this simulates that case
    // without widening the tool's real input type to `any`.
    const input = {
      from: "ADI",
      to: "BCT",
      date: "2026-12-25", // should be ignored
      extraKey: "model_hallucination",
    } as unknown as Parameters<typeof tools.search_trains.execute>[0];

    const result = await tools.search_trains.execute(input, EXEC_OPTS);

    expect(result).not.toHaveProperty("error");
    expect(Array.isArray(result)).toBe(true);

    const parsedUrl = new URL(capturedUrl);
    expect(parsedUrl.searchParams.get("days")).toBe("1");
    expect(parsedUrl.searchParams.get("date")).toBe(EXPECTED_JOURNEY_DATE);
    expect(parsedUrl.searchParams.get("date")).not.toBe("2026-12-25");
    // Ensure "2026-12-25" is nowhere in the query string
    expect(capturedUrl).not.toContain("2026-12-25");
    expect(capturedUrl).not.toContain("extraKey");
  });

  it("search_trains overrides from/to with ctx.slots.from.code / ctx.slots.to.code and records trace", async () => {
    let capturedUrl = "";
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      capturedUrl = typeof input === "string" ? input : input.toString();
      return new Response(JSON.stringify({ trains: [mockCannedBackendTrain] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const slots: Slots = {
      from: { code: "ADI", query: "Ahmedabad", confidence: 0.98 },
      to: { code: "BCT", query: "Mumbai Central", confidence: 0.95 },
      date: { iso: EXPECTED_JOURNEY_DATE, label: "Tomorrow", locked: true },
      passengers: 1,
      quota: "TQ",
      missing: [],
    };

    const trace: ToolTrace[] = [];
    const ctx: ToolContext = {
      now: TEST_NOW,
      sessionId: "session-123",
      apiBase: "http://backend.local",
      slots,
      trace,
      fetchImpl: mockFetch as unknown as typeof fetch,
    };

    const tools = createPlannerTools(ctx);
    // Model sends station names instead of station codes
    const result = await tools.search_trains.execute(
      { from: "Ahmedabad Junction", to: "Mumbai" },
      EXEC_OPTS,
    );

    expect(result).not.toHaveProperty("error");
    const parsedUrl = new URL(capturedUrl);
    expect(parsedUrl.searchParams.get("from")).toBe("ADI");
    expect(parsedUrl.searchParams.get("to")).toBe("BCT");

    const slotOverrideTrace = trace.find((t) => t.name === "slot_override");
    expect(slotOverrideTrace).toBeDefined();
    expect(slotOverrideTrace?.status).toBe("ok");
  });

  it("serves a second identical call from cache with fetch called once", async () => {
    let fetchCount = 0;
    const mockFetch = vi.fn(async () => {
      fetchCount++;
      return new Response(JSON.stringify({ trains: [mockCannedBackendTrain] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const trace: ToolTrace[] = [];
    const ctx: ToolContext = {
      now: TEST_NOW,
      sessionId: "session-123",
      apiBase: "http://backend.local",
      trace,
      fetchImpl: mockFetch as unknown as typeof fetch,
    };

    const tools = createPlannerTools(ctx);
    const args = { from: "ADI", to: "BCT" };

    const first = await tools.search_trains.execute(args, EXEC_OPTS);
    expect(first).not.toHaveProperty("error");
    expect(fetchCount).toBe(1);

    const second = await tools.search_trains.execute(args, EXEC_OPTS);
    expect(second).not.toHaveProperty("error");
    expect(fetchCount).toBe(1); // Cached! Not called again

    const cachedTrace = trace.find((t) => t.name === "search_trains" && t.status === "cached");
    expect(cachedTrace).toBeDefined();
    expect(cachedTrace?.cacheHit).toBe(true);
  });

  it("yields { error } on 500 without throwing", async () => {
    const mockFetch = vi.fn(async () => {
      return new Response("Internal Server Error", { status: 500 });
    });

    const trace: ToolTrace[] = [];
    const ctx: ToolContext = {
      now: TEST_NOW,
      sessionId: "session-123",
      apiBase: "http://backend.local",
      trace,
      fetchImpl: mockFetch as unknown as typeof fetch,
    };

    const tools = createPlannerTools(ctx);
    let result: unknown;
    await expect(
      (async () => {
        result = await tools.search_trains.execute({ from: "ADI", to: "BCT" }, EXEC_OPTS);
      })(),
    ).resolves.not.toThrow();

    expect(result).toHaveProperty("error");
    expect(typeof (result as { error?: unknown }).error).toBe("string");
  });

  it("yields { error } on timeout without throwing", async () => {
    const mockFetch = vi.fn(async () => {
      const err = new Error("The operation was aborted due to timeout");
      err.name = "TimeoutError";
      throw err;
    });

    const trace: ToolTrace[] = [];
    const ctx: ToolContext = {
      now: TEST_NOW,
      sessionId: "session-123",
      apiBase: "http://backend.local",
      trace,
      fetchImpl: mockFetch as unknown as typeof fetch,
    };

    const tools = createPlannerTools(ctx);
    let result: unknown;
    await expect(
      (async () => {
        result = await tools.search_trains.execute({ from: "ADI", to: "BCT" }, EXEC_OPTS);
      })(),
    ).resolves.not.toThrow();

    expect(result).toHaveProperty("error");
    expect(typeof (result as { error?: unknown }).error).toBe("string");
  });

  it("propose_plan grounds candidates against ctx.results and echoes input when every citation resolves", async () => {
    const trace: ToolTrace[] = [];
    // ctx.results is the resultId -> payload map search_trains/reliability/confirmation
    // fill as they run; propose_plan grounds citations against it (grounding.ts).
    const results = new Map<string, unknown>([
      ["r-12902", { trainNumber: "12902", classes: [{ code: "SL" }] }],
      ["conf-12902-SL", { trainNumber: "12902" }],
    ]);
    const ctx: ToolContext = {
      now: TEST_NOW,
      sessionId: "session-123",
      apiBase: "http://backend.local",
      trace,
      results,
    };

    const tools = createPlannerTools(ctx);

    const sampleProposal: PlanProposal = {
      status: "found",
      slots: {
        from: { code: "ADI", query: "Ahmedabad", confidence: 1 },
        to: { code: "BCT", query: "Mumbai Central", confidence: 1 },
        date: { iso: EXPECTED_JOURNEY_DATE, label: "Tomorrow", locked: true },
        classCode: "SL",
        passengers: 1,
        quota: "TQ",
        missing: [],
      },
      candidates: [
        {
          resultId: "r-12902",
          trainNumber: "12902",
          classCode: "SL",
          date: EXPECTED_JOURNEY_DATE,
          role: "primary",
          reasons: [{ text: "High confirmation odds", resultId: "conf-12902-SL" }],
          warnings: [],
        },
      ],
      suggestions: ["Stage booking 5 minutes prior to 10:00"],
      disclaimer: DISCLAIMER,
    };

    const res = await tools.propose_plan.execute(sampleProposal, EXEC_OPTS);
    expect(res).toEqual(sampleProposal);
    expect(trace).toContainEqual(expect.objectContaining({ name: "propose_plan", status: "ok" }));
    expect(ctx.groundingStripped ?? []).toHaveLength(0);
  });

  it("propose_plan strips a candidate whose resultId is not in ctx.results", async () => {
    const trace: ToolTrace[] = [];
    const ctx: ToolContext = {
      now: TEST_NOW,
      sessionId: "session-123",
      apiBase: "http://backend.local",
      trace,
      results: new Map(), // nothing resolved -> every citation is ungrounded
    };

    const tools = createPlannerTools(ctx);

    const proposal: PlanProposal = {
      status: "found",
      slots: {
        from: { code: "ADI", query: "Ahmedabad", confidence: 1 },
        to: { code: "BCT", query: "Mumbai Central", confidence: 1 },
        date: { iso: EXPECTED_JOURNEY_DATE, label: "Tomorrow", locked: true },
        classCode: "SL",
        passengers: 1,
        quota: "TQ",
        missing: [],
      },
      candidates: [
        {
          resultId: "r-99999",
          trainNumber: "99999",
          classCode: "SL",
          date: EXPECTED_JOURNEY_DATE,
          role: "primary",
          reasons: [],
          warnings: [],
        },
      ],
      suggestions: [],
      disclaimer: DISCLAIMER,
    };

    // execute()'s declared return type is `OUTPUT | AsyncIterable<OUTPUT>` (the AI SDK's
    // generic ToolExecuteFunction signature covers streaming tools); propose_plan's actual
    // implementation always resolves a single PlanProposal, never an async iterable.
    const res = (await tools.propose_plan.execute(proposal, EXEC_OPTS)) as PlanProposal;
    expect(res.status).toBe("not_found");
    expect(res.candidates).toHaveLength(0);
    expect(ctx.groundingStripped).toContain("r-99999");
  });

  it("executes search_stations, reliability, confirmation, and window tools", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/stations")) {
        return new Response(
          JSON.stringify({
            stations: [
              { code: "ADI", name: "Ahmedabad Junction", city: "Ahmedabad", aliases: ["Ahmedabad"] },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/reliability")) {
        return new Response(
          JSON.stringify({
            trainNumber: "12902",
            category: "superfast",
            isSpecial: false,
            avgDelayMin: 12,
            p90DelayMin: 35,
            onTimePct30d: 88,
            seasonalRisk: { fogDecJan: 0.1, monsoonJunSep: 0.2, festivalOctNov: 0.15 },
            sampleDays: 30,
            asOf: "2026-09-03",
            source: "synthetic-v1",
            illustrative: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/confirmation")) {
        return new Response(
          JSON.stringify({
            state: "AVL",
            probability: 0.95,
            confidence: "high",
            basis: { historicalConfirmRate: 0.94 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/window")) {
        return new Response(
          JSON.stringify({
            opensAt: 1787881800000,
            closesAt: 1787932380000,
            state: "upcoming",
            rule: "Tatkal opens at 10:00 IST one calendar day before departure.",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("Not found", { status: 404 });
    });

    const trace: ToolTrace[] = [];
    const ctx: ToolContext = {
      now: TEST_NOW,
      sessionId: "session-123",
      apiBase: "http://backend.local",
      trace,
      fetchImpl: mockFetch as unknown as typeof fetch,
    };

    const tools = createPlannerTools(ctx);

    const stations = await tools.search_stations.execute({ q: "Ahmedabad" }, EXEC_OPTS);
    expect(stations).not.toHaveProperty("error");
    expect(stations).toEqual([
      expect.objectContaining({ code: "ADI", name: "Ahmedabad Junction" }),
    ]);

    const rel = await tools.get_train_reliability.execute({ trainNumber: "12902" }, EXEC_OPTS);
    expect(rel).not.toHaveProperty("error");
    expect(rel).toEqual(expect.objectContaining({ resultId: "rel-12902", trainNumber: "12902" }));

    const conf = await tools.get_confirmation_probability.execute(
      { trainNumber: "12902", classCode: "SL" },
      EXEC_OPTS,
    );
    expect(conf).not.toHaveProperty("error");
    expect(conf).toEqual(expect.objectContaining({ resultId: "conf-12902-SL", state: "AVL" }));

    const win = await tools.get_tatkal_window.execute(
      { trainNumber: "12902", classCode: "SL" },
      EXEC_OPTS,
    );
    expect(win).not.toHaveProperty("error");
    expect(win).toEqual(expect.objectContaining({ resultId: "win-12902", state: "upcoming" }));
  });
});
