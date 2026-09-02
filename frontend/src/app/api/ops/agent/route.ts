import { getSessionStore } from "@/agent/runtime";
import type { AgentOpsSummary } from "@/lib/contract";

export const runtime = "nodejs";

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export async function GET(): Promise<Response> {
  const store = getSessionStore();
  const sessions = await store.list();

  const now = Date.now();
  const oneDayAgo = now - 24 * 60 * 60 * 1000;

  let sessions24h = 0;
  let turns24h = 0;
  let toolCalls24h = 0;
  const assistantMs: number[] = [];
  let groundingRejections = 0;
  let fallbacks = 0;

  for (const session of sessions) {
    if (session.createdAt >= oneDayAgo) {
      sessions24h++;
    }

    for (const turn of session.turns) {
      const turnTime = typeof turn.at === "number" && turn.at > 0 ? turn.at : session.createdAt;
      if (turnTime >= oneDayAgo) {
        turns24h++;
        if (turn.toolCalls) {
          toolCalls24h += turn.toolCalls.length;
        }
      }

      if (turn.role === "assistant" && typeof turn.ms === "number") {
        assistantMs.push(turn.ms);
      }

      if (turn.counters) {
        if (typeof turn.counters.groundingRejections === "number") {
          groundingRejections += turn.counters.groundingRejections;
        }
        if (typeof turn.counters.fallbacks === "number") {
          fallbacks += turn.counters.fallbacks;
        }
      }
    }
  }

  const summary: AgentOpsSummary = {
    sessions24h,
    turns24h,
    toolCalls24h,
    p50TurnMs: median(assistantMs),
    groundingRejections,
    fallbacks,
    sttSeconds: 0,
    generatedAt: Date.now(),
  };

  return new Response(JSON.stringify(summary), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
}
