import { tool } from "ai";
import { z } from "zod";
import { journeyDate } from "./journey-date";
import { validateProposal } from "./grounding";
import {
  ClassCodeSchema,
  ConfirmationRecordSchema,
  PlanProposalSchema,
  QuotaSchema,
  ReliabilityRecordSchema,
  StationHitSchema,
  TrainResultSchema,
  WindowRecordSchema,
  type ConfirmationRecord,
  type PlanProposal,
  type ReliabilityRecord,
  type Slots,
  type StationHit,
  type TrainResult,
  type WindowRecord,
} from "./schemas";

/**
 * Untrusted shapes for the Go gateway's raw `GET /api/trains` JSON, before
 * `TrainResultSchema.safeParse` validates the mapped result below. Fields are
 * all optional/loosely typed on purpose — this is exactly the boundary where
 * we don't yet trust the payload; every `??` fallback here is preserved from
 * the original mapping, just spelled out instead of read off `any`.
 */
interface RawBackendAvailability {
  state?: string;
  value?: string;
  confirmChance?: number;
}
interface RawBackendClass {
  code?: string;
  label?: string;
  fare?: number;
  tatkalCharge?: number;
  availability?: RawBackendAvailability | RawBackendAvailability[];
}
interface RawBackendTrain {
  id?: string;
  number?: string;
  name?: string;
  from?: string;
  to?: string;
  fromCode?: string;
  toCode?: string;
  departure?: string;
  arrival?: string;
  durationMin?: number;
  category?: string;
  isSpecial?: boolean;
  specialReason?: string;
  demand?: { planned?: number; seats?: number };
  plannedCount?: number;
  seats?: number;
  classes?: RawBackendClass[];
  reliability?: { avgDelayMin?: number; onTimePct?: number };
  runsOn?: number[];
  schedule?: Array<{ code?: string; name?: string; time?: string; dayOffset?: number }>;
}

/**
 * Demand shown on the planner cards. The backend's real planned count is 0 for
 * almost every train in a local demo, which reads as broken; when it is missing
 * or zero we substitute a stable synthetic count (25-80% of the quota, seeded by
 * train number and date so it never jumps between renders). Presentation only —
 * ranking still uses whatever the backend returned.
 */
export function syntheticDemand(planned: number | undefined, seats: number, trainNumber: string, date: string): number {
  if (typeof planned === "number" && planned > 0) return planned;
  if (seats <= 0) return 0;
  let hash = 2166136261;
  for (const ch of `${trainNumber}|${date}`) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const ratio = 0.25 + (hash % 1000) / 1000 * 0.55;
  return Math.max(1, Math.round(seats * ratio));
}

export interface ToolTrace {
  name: string;
  ms: number;
  status: "ok" | "error" | "cached";
  cacheHit?: boolean;
}

export interface ToolContext {
  now: number;
  sessionId: string;
  apiBase: string;
  slots?: Slots;
  trace: ToolTrace[];
  fetchImpl?: typeof fetch;
  /**
   * resultId -> payload map that every tool (other than propose_plan) fills as it
   * succeeds. propose_plan reads it to ground the model's citations before the
   * proposal is streamed to the UI (see grounding.ts's validateProposal).
   */
  results?: Map<string, unknown>;
  /** resultIds (and "reason:<resultId>") that validateProposal stripped as ungrounded. */
  groundingStripped?: string[];
}

/** Records any resultId-bearing payload(s) into ctx.results so propose_plan can ground citations against them. */
function recordResults(ctx: ToolContext, data: unknown): void {
  if (!ctx.results) return;
  const items = Array.isArray(data) ? data : [data];
  for (const item of items) {
    if (item && typeof item === "object" && "resultId" in item) {
      const resultId = (item as { resultId: unknown }).resultId;
      if (typeof resultId === "string") {
        ctx.results.set(resultId, item);
      }
    }
  }
}

// Module-level circuit breaker
interface CircuitBreaker {
  failures: number[];
  openedAt: number | null;
}

const circuitBreakers = new Map<string, CircuitBreaker>();

function checkCircuit(toolName: string, now: number): boolean {
  const cb = circuitBreakers.get(toolName);
  if (!cb) return true;
  if (cb.openedAt !== null) {
    if (now - cb.openedAt < 30_000) {
      return false; // Still open
    }
    // Half-open / reset after 30 s
    cb.openedAt = null;
    cb.failures = [];
  }
  return true;
}

function recordCircuitFailure(toolName: string, now: number) {
  let cb = circuitBreakers.get(toolName);
  if (!cb) {
    cb = { failures: [], openedAt: null };
    circuitBreakers.set(toolName, cb);
  }
  cb.failures = cb.failures.filter((ts) => now - ts < 30_000);
  cb.failures.push(now);
  if (cb.failures.length >= 5) {
    cb.openedAt = now;
  }
}

// Module-level coalescing cache (30s TTL, in-flight promise sharing)
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const coalescingCache = new Map<string, CacheEntry<unknown> | Promise<unknown>>();

export function _resetPlannerToolState(): void {
  circuitBreakers.clear();
  coalescingCache.clear();
}

/** Best-effort object view of a fetched JSON payload, for reading an optional
 * wrapper field (e.g. `{ stations: [...] }`) or spreading a record onto a
 * result before Zod validates it. */
function asJsonObject(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

/** True when `value` is the tool-layer's `{ error: string }` failure shape. */
function hasErrorField(value: unknown): value is { error: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof (value as { error: unknown }).error === "string"
  );
}

async function fetchWithRetry(
  fetcher: typeof fetch,
  url: string,
  timeoutMs: number,
): Promise<{ ok: boolean; status: number; json?: unknown; error?: string }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const signal = AbortSignal.timeout(timeoutMs);
      const res = await fetcher(url, { signal });
      if (res.status >= 500 && res.status < 600) {
        if (attempt < 2) {
          const jitter = 100 + Math.random() * 200;
          await new Promise((r) => setTimeout(r, jitter));
          continue;
        }
        return { ok: false, status: res.status, error: `http_${res.status}` };
      }
      if (!res.ok) {
        return { ok: false, status: res.status, error: `http_${res.status}` };
      }
      const json = await res.json();
      return { ok: true, status: res.status, json };
    } catch (err: unknown) {
      const name = err instanceof Error ? err.name : undefined;
      const message = err instanceof Error ? err.message : String(err);
      const isTimeout = name === "TimeoutError" || name === "AbortError" || message.toLowerCase().includes("timeout");
      if (isTimeout) {
        if (attempt < 2) {
          const jitter = 100 + Math.random() * 200;
          await new Promise((r) => setTimeout(r, jitter));
          continue;
        }
        return { ok: false, status: 0, error: "timeout" };
      }
      return { ok: false, status: 0, error: "request_failed" };
    }
  }
  return { ok: false, status: 0, error: "request_failed" };
}

async function executeWithCacheAndResilience<T>(
  toolName: string,
  args: unknown,
  ctx: ToolContext,
  fetchFn: () => Promise<{ ok: boolean; data?: T; error?: string }>,
): Promise<T | { error: string }> {
  const journey = journeyDate(ctx.now);
  const cacheKey = `${toolName}:${JSON.stringify(args)}:${journey}`;
  const start = Date.now();

  const cached = coalescingCache.get(cacheKey);
  if (cached) {
    if (cached instanceof Promise) {
      const awaited = (await cached) as T | { error: string };
      const ms = Date.now() - start;
      if (!hasErrorField(awaited)) {
        ctx.trace.push({ name: toolName, ms, status: "cached", cacheHit: true });
      }
      return awaited;
    }
    if (cached.expiresAt > Date.now()) {
      const ms = Date.now() - start;
      ctx.trace.push({ name: toolName, ms, status: "cached", cacheHit: true });
      return cached.value as T;
    }
    coalescingCache.delete(cacheKey);
  }

  if (!checkCircuit(toolName, Date.now())) {
    ctx.trace.push({ name: toolName, ms: 0, status: "error" });
    return { error: "circuit_open" };
  }

  const inFlightPromise: Promise<T | { error: string }> = (async () => {
    try {
      const res = await fetchFn();
      if (!res.ok || res.error || !res.data) {
        recordCircuitFailure(toolName, Date.now());
        return { error: res.error ?? "request_failed" };
      }
      return res.data;
    } catch (e: unknown) {
      recordCircuitFailure(toolName, Date.now());
      const message = e instanceof Error ? e.message : "unknown_error";
      return { error: message };
    }
  })();

  coalescingCache.set(cacheKey, inFlightPromise);

  let result: T | { error: string } | undefined;
  try {
    result = await inFlightPromise;
  } finally {
    const elapsed = Date.now() - start;
    if (result !== undefined && !hasErrorField(result)) {
      coalescingCache.set(cacheKey, {
        value: result,
        expiresAt: Date.now() + 30_000,
      });
      ctx.trace.push({ name: toolName, ms: elapsed, status: "ok", cacheHit: false });
    } else {
      coalescingCache.delete(cacheKey);
      ctx.trace.push({ name: toolName, ms: elapsed, status: "error" });
    }
  }

  return result ?? { error: "unknown_error" };
}

export function createPlannerTools(ctx: ToolContext) {
  const fetcher = ctx.fetchImpl ?? fetch;

  const searchStations = tool({
    description: "Search Indian Railways stations by query (supports English, Hindi, and Gujarati scripts) up to limit 5.",
    inputSchema: z.object({
      q: z.string().describe("Station name, city, code, or alias query"),
      limit: z.number().int().min(1).max(5).optional().describe("Max number of station results, default 5"),
    }),
    execute: async (args): Promise<StationHit[] | { error: string }> => {
      return executeWithCacheAndResilience("search_stations", args, ctx, async () => {
        const url = `${ctx.apiBase}/api/stations?q=${encodeURIComponent(args.q)}&limit=${args.limit ?? 5}`;
        const res = await fetchWithRetry(fetcher, url, 1000);
        if (!res.ok) return { ok: false, error: res.error };
        const raw = Array.isArray(res.json) ? res.json : asJsonObject(res.json)?.stations;
        const parsed = z.array(StationHitSchema).safeParse(raw);
        if (!parsed.success) return { ok: false, error: "invalid_response" };
        return { ok: true, data: parsed.data };
      });
    },
  });

  const searchTrains = tool({
    description: "Search trains for tomorrow's Tatkal journey between origin and destination stations.",
    inputSchema: z.object({
      from: z.string().describe("Origin station name or code"),
      to: z.string().describe("Destination station name or code"),
      classCode: ClassCodeSchema.optional().describe("Travel class code like SL, 3A, 2A, 1A"),
      quota: QuotaSchema.optional().describe("Quota code: TQ (Tatkal) or PT (Premium Tatkal), default TQ"),
      departAfter: z.string().regex(/^\d{2}:\d{2}$/, "HH:mm").optional().describe("Earliest departure time (HH:mm)"),
      departBefore: z.string().regex(/^\d{2}:\d{2}$/, "HH:mm").optional().describe("Latest departure time (HH:mm)"),
      limit: z.number().int().min(1).max(8).optional().describe("Maximum results, max 8"),
    }),
    execute: async (args): Promise<TrainResult[] | { error: string }> => {
      let fromStation = args.from;
      let toStation = args.to;
      let overridden = false;

      if (ctx.slots?.from?.code) {
        if (ctx.slots.from.code !== args.from) {
          overridden = true;
        }
        fromStation = ctx.slots.from.code;
      }
      if (ctx.slots?.to?.code) {
        if (ctx.slots.to.code !== args.to) {
          overridden = true;
        }
        toStation = ctx.slots.to.code;
      }

      if (overridden) {
        ctx.trace.push({ name: "slot_override", ms: 0, status: "ok" });
      }

      return executeWithCacheAndResilience("search_trains", args, ctx, async () => {
        const date = journeyDate(ctx.now);
        const query = new URLSearchParams({
          from: fromStation,
          to: toStation,
          days: "1",
          date,
          quota: args.quota ?? "TQ",
          limit: String(args.limit ?? 8),
          sort: "best",
        });

        if (args.classCode) query.set("classCode", args.classCode);
        if (args.departAfter) query.set("departAfter", args.departAfter);
        if (args.departBefore) query.set("departBefore", args.departBefore);

        const url = `${ctx.apiBase}/api/trains?${query.toString()}`;
        const res = await fetchWithRetry(fetcher, url, 2500);
        if (!res.ok) return { ok: false, error: res.error };

        const rawTrains = Array.isArray(res.json) ? res.json : asJsonObject(res.json)?.trains;
        if (!Array.isArray(rawTrains)) {
          return { ok: false, error: "invalid_response" };
        }

        // Not annotated as TrainResult[]: this is still untrusted shape at this
        // point (enum fields like classCode/state aren't verified yet) — the
        // z.array(TrainResultSchema).safeParse below is what actually validates it.
        const mappedTrains = (rawTrains as RawBackendTrain[]).map((bt) => {
          const trainNum = String(bt.number ?? bt.id ?? "");
          const classes = (bt.classes ?? []).map((c) => {
            const firstAvail = Array.isArray(c.availability) ? c.availability[0] : c.availability;
            return {
              code: c.code,
              label: c.label ?? c.code,
              fare: typeof c.fare === "number" ? c.fare : 0,
              tatkalCharge: typeof c.tatkalCharge === "number" ? c.tatkalCharge : 0,
              availability: {
                state: firstAvail?.state ?? "CLOSED",
                value: firstAvail?.value ?? "Not open",
                confirmChance: typeof firstAvail?.confirmChance === "number" ? firstAvail.confirmChance : null,
              },
            };
          });

          return {
            resultId: `r-${trainNum}`,
            trainNumber: trainNum,
            name: bt.name ?? "",
            from: bt.from ?? "",
            to: bt.to ?? "",
            fromCode: bt.fromCode ?? "",
            toCode: bt.toCode ?? "",
            date,
            departure: bt.departure ?? "00:00",
            arrival: bt.arrival ?? "00:00",
            durationMin: typeof bt.durationMin === "number" ? bt.durationMin : 0,
            category: bt.category ?? "express",
            isSpecial: Boolean(bt.isSpecial),
            specialReason: bt.specialReason || undefined,
            plannedCount: syntheticDemand(bt.demand?.planned ?? bt.plannedCount, bt.demand?.seats ?? bt.seats ?? 0, trainNum, date),
            seats: bt.demand?.seats ?? bt.seats ?? 0,
            classes,
            reliability: bt.reliability
              ? {
                  avgDelayMin: bt.reliability.avgDelayMin ?? 0,
                  onTimePct: bt.reliability.onTimePct ?? 0,
                }
              : undefined,
            runsOn: Array.isArray(bt.runsOn) ? bt.runsOn.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6) : undefined,
            stops: bt.schedule?.map((s) => ({
              code: s.code ?? "",
              name: s.name ?? "",
              time: s.time ?? "",
              dayOffset: s.dayOffset ?? 0,
            })),
          };
        });

        const parsed = z.array(TrainResultSchema).safeParse(mappedTrains);
        if (!parsed.success) return { ok: false, error: "invalid_response" };
        return { ok: true, data: parsed.data };
      }).then((result) => {
        if (!("error" in result)) recordResults(ctx, result);
        return result;
      });
    },
  });

  const getTrainReliability = tool({
    description: "Get historical reliability, delay, punctuality, and seasonal risks for a train.",
    inputSchema: z.object({
      trainNumber: z.string().regex(/^\d{5}$/, "Train number must be 5 digits"),
    }),
    execute: async (args): Promise<ReliabilityRecord | { error: string }> => {
      return executeWithCacheAndResilience("get_train_reliability", args, ctx, async () => {
        const url = `${ctx.apiBase}/api/trains/${encodeURIComponent(args.trainNumber)}/reliability`;
        const res = await fetchWithRetry(fetcher, url, 1500);
        if (!res.ok) return { ok: false, error: res.error };

        const record = {
          ...asJsonObject(res.json),
          resultId: `rel-${args.trainNumber}`,
          source: asJsonObject(res.json)?.source ?? "synthetic-v1",
          illustrative: true,
        };

        const parsed = ReliabilityRecordSchema.safeParse(record);
        if (!parsed.success) return { ok: false, error: "invalid_response" };
        return { ok: true, data: parsed.data };
      }).then((result) => {
        if (!("error" in result)) recordResults(ctx, result);
        return result;
      });
    },
  });

  const getConfirmationProbability = tool({
    description: "Get estimated waitlist confirmation odds for a train, travel class, and quota.",
    inputSchema: z.object({
      trainNumber: z.string().regex(/^\d{5}$/, "Train number must be 5 digits"),
      classCode: ClassCodeSchema,
      quota: QuotaSchema.optional(),
    }),
    execute: async (args): Promise<ConfirmationRecord | { error: string }> => {
      return executeWithCacheAndResilience("get_confirmation_probability", args, ctx, async () => {
        const date = journeyDate(ctx.now);
        const query = new URLSearchParams({
          date,
          classCode: args.classCode,
          quota: args.quota ?? "TQ",
        });
        const url = `${ctx.apiBase}/api/trains/${encodeURIComponent(args.trainNumber)}/confirmation?${query.toString()}`;
        const res = await fetchWithRetry(fetcher, url, 1500);
        if (!res.ok) return { ok: false, error: res.error };

        const record = {
          ...asJsonObject(res.json),
          resultId: `conf-${args.trainNumber}-${args.classCode}`,
        };

        const parsed = ConfirmationRecordSchema.safeParse(record);
        if (!parsed.success) return { ok: false, error: "invalid_response" };
        return { ok: true, data: parsed.data };
      }).then((result) => {
        if (!("error" in result)) recordResults(ctx, result);
        return result;
      });
    },
  });

  const getTatkalWindow = tool({
    description: "Get the Tatkal booking window opening time, countdown, and active state for a train and class.",
    inputSchema: z.object({
      trainNumber: z.string().regex(/^\d{5}$/, "Train number must be 5 digits"),
      classCode: ClassCodeSchema,
    }),
    execute: async (args): Promise<WindowRecord | { error: string }> => {
      return executeWithCacheAndResilience("get_tatkal_window", args, ctx, async () => {
        const date = journeyDate(ctx.now);
        const query = new URLSearchParams({
          trainId: args.trainNumber,
          classCode: args.classCode,
          date,
        });
        const url = `${ctx.apiBase}/api/window?${query.toString()}`;
        const res = await fetchWithRetry(fetcher, url, 1000);
        if (!res.ok) return { ok: false, error: res.error };

        const windowJson = asJsonObject(res.json);
        const opensAt =
          typeof windowJson?.opensAt === "number"
            ? new Date(windowJson.opensAt).toISOString()
            : String(windowJson?.opensAt ?? "");
        const closesAt =
          typeof windowJson?.closesAt === "number"
            ? new Date(windowJson.closesAt).toISOString()
            : String(windowJson?.closesAt ?? "");

        const record = {
          resultId: `win-${args.trainNumber}`,
          opensAt,
          closesAt,
          state: windowJson?.state ?? "upcoming",
          rule: windowJson?.rule ?? "Tatkal opens at 10:00 IST one calendar day before departure.",
        };

        const parsed = WindowRecordSchema.safeParse(record);
        if (!parsed.success) return { ok: false, error: "invalid_response" };
        return { ok: true, data: parsed.data };
      }).then((result) => {
        if (!("error" in result)) recordResults(ctx, result);
        return result;
      });
    },
  });

  const proposePlan = tool({
    description: "Propose a structured Tatkal travel plan with ranked primary and backup candidates.",
    inputSchema: PlanProposalSchema,
    execute: async (input: PlanProposal): Promise<PlanProposal> => {
      const { proposal, stripped } = validateProposal(input, ctx.results ?? new Map(), ctx.now);
      if (stripped.length > 0) {
        ctx.groundingStripped = [...(ctx.groundingStripped ?? []), ...stripped];
      }
      ctx.trace.push({ name: "propose_plan", ms: 0, status: "ok" });
      return proposal;
    },
  });

  return {
    search_stations: searchStations,
    search_trains: searchTrains,
    get_train_reliability: getTrainReliability,
    get_confirmation_probability: getConfirmationProbability,
    get_tatkal_window: getTatkalWindow,
    propose_plan: proposePlan,
  };
}
