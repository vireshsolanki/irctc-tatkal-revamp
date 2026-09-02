import { tool } from "ai";
import { z } from "zod";
import { journeyDate } from "./journey-date";
import {
  ClassCodeSchema,
  ConfirmationRecordSchema,
  PlanProposalSchema,
  QuotaSchema,
  ReliabilityRecordSchema,
  StationHitSchema,
  TrainResultSchema,
  WindowRecordSchema,
  type ClassCode,
  type ConfirmationRecord,
  type PlanProposal,
  type Quota,
  type ReliabilityRecord,
  type Slots,
  type StationHit,
  type TrainResult,
  type WindowRecord,
} from "./schemas";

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

const coalescingCache = new Map<string, CacheEntry<any> | Promise<any>>();

export function _resetPlannerToolState(): void {
  circuitBreakers.clear();
  coalescingCache.clear();
}

async function fetchWithRetry(
  fetcher: typeof fetch,
  url: string,
  timeoutMs: number,
): Promise<{ ok: boolean; status: number; json?: any; error?: string }> {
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
    } catch (err: any) {
      const isTimeout =
        err?.name === "TimeoutError" ||
        err?.name === "AbortError" ||
        (typeof err?.message === "string" && err.message.toLowerCase().includes("timeout"));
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
      const awaited = await cached;
      const ms = Date.now() - start;
      if (awaited && !awaited.error) {
        ctx.trace.push({ name: toolName, ms, status: "cached", cacheHit: true });
        return awaited;
      }
      return awaited;
    }
    if (cached.expiresAt > Date.now()) {
      const ms = Date.now() - start;
      ctx.trace.push({ name: toolName, ms, status: "cached", cacheHit: true });
      return cached.value;
    }
    coalescingCache.delete(cacheKey);
  }

  if (!checkCircuit(toolName, Date.now())) {
    ctx.trace.push({ name: toolName, ms: 0, status: "error" });
    return { error: "circuit_open" };
  }

  const inFlightPromise = (async () => {
    try {
      const res = await fetchFn();
      if (!res.ok || res.error || !res.data) {
        recordCircuitFailure(toolName, Date.now());
        return { error: res.error ?? "request_failed" };
      }
      return res.data;
    } catch (e: any) {
      recordCircuitFailure(toolName, Date.now());
      return { error: e?.message ?? "unknown_error" };
    }
  })();

  coalescingCache.set(cacheKey, inFlightPromise);

  let result: any;
  try {
    result = await inFlightPromise;
  } finally {
    const elapsed = Date.now() - start;
    if (result && !result.error) {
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

  return result;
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
        const raw = Array.isArray(res.json) ? res.json : res.json?.stations;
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

        const rawTrains = Array.isArray(res.json) ? res.json : res.json?.trains;
        if (!Array.isArray(rawTrains)) {
          return { ok: false, error: "invalid_response" };
        }

        const mappedTrains: TrainResult[] = rawTrains.map((bt: any) => {
          const trainNum = String(bt.number ?? bt.id ?? "");
          const classes = (bt.classes || []).map((c: any) => {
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
            plannedCount: bt.demand?.planned ?? bt.plannedCount ?? 0,
            seats: bt.demand?.seats ?? bt.seats ?? 0,
            classes,
            reliability: bt.reliability
              ? {
                  avgDelayMin: bt.reliability.avgDelayMin ?? 0,
                  onTimePct: bt.reliability.onTimePct ?? 0,
                }
              : undefined,
          };
        });

        const parsed = z.array(TrainResultSchema).safeParse(mappedTrains);
        if (!parsed.success) return { ok: false, error: "invalid_response" };
        return { ok: true, data: parsed.data };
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
          ...res.json,
          resultId: `rel-${args.trainNumber}`,
          source: res.json?.source ?? "synthetic-v1",
          illustrative: true,
        };

        const parsed = ReliabilityRecordSchema.safeParse(record);
        if (!parsed.success) return { ok: false, error: "invalid_response" };
        return { ok: true, data: parsed.data };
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
          ...res.json,
          resultId: `conf-${args.trainNumber}-${args.classCode}`,
        };

        const parsed = ConfirmationRecordSchema.safeParse(record);
        if (!parsed.success) return { ok: false, error: "invalid_response" };
        return { ok: true, data: parsed.data };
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

        const opensAt =
          typeof res.json?.opensAt === "number"
            ? new Date(res.json.opensAt).toISOString()
            : String(res.json?.opensAt ?? "");
        const closesAt =
          typeof res.json?.closesAt === "number"
            ? new Date(res.json.closesAt).toISOString()
            : String(res.json?.closesAt ?? "");

        const record = {
          resultId: `win-${args.trainNumber}`,
          opensAt,
          closesAt,
          state: res.json?.state ?? "upcoming",
          rule: res.json?.rule ?? "Tatkal opens at 10:00 IST one calendar day before departure.",
        };

        const parsed = WindowRecordSchema.safeParse(record);
        if (!parsed.success) return { ok: false, error: "invalid_response" };
        return { ok: true, data: parsed.data };
      });
    },
  });

  const proposePlan = tool({
    description: "Propose a structured Tatkal travel plan with ranked primary and backup candidates.",
    inputSchema: PlanProposalSchema,
    execute: async (input: PlanProposal): Promise<PlanProposal> => {
      ctx.trace.push({ name: "propose_plan", ms: 0, status: "ok" });
      return input;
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
