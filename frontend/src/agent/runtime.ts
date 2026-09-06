import * as path from "node:path";
import { JsonlSessionStore, MemorySessionStore, type SessionStore } from "./session-store";
import { ipLimiter, sessionLimiter, sttLimiter, type RateLimiter } from "./rate-limit";

export const SESSION_COOKIE = "p10_session";

/**
 * Thrown by pipeline.ts's rate-limit gate (session 20/10 min, IP 60/10 min).
 * chat/route.ts catches this to produce a 429 envelope with a Retry-After
 * header; other callers (the eval route, tests) see a rejected promise.
 */
export class RateLimited extends Error {
  readonly retryAfterSec: number;
  readonly scope: "session" | "ip";

  constructor(retryAfterSec: number, scope: "session" | "ip") {
    super(`Rate limited (${scope}): retry after ${retryAfterSec}s`);
    this.name = "RateLimited";
    this.retryAfterSec = retryAfterSec;
    this.scope = scope;
  }
}

interface GlobalWithSingletons {
  __sessionStore?: SessionStore;
  __ipLimiter?: RateLimiter;
  __sessionLimiter?: RateLimiter;
  __sttLimiter?: RateLimiter;
}

const g = globalThis as unknown as GlobalWithSingletons;

export function getSessionStore(): SessionStore {
  if (!g.__sessionStore) {
    if (process.env.NODE_ENV === "test") {
      g.__sessionStore = new MemorySessionStore();
    } else {
      const dir = process.env.SESSION_DIR ?? path.join(process.cwd(), ".data", "sessions");
      g.__sessionStore = new JsonlSessionStore(dir);
    }
  }
  return g.__sessionStore;
}

export function getIpLimiter(): RateLimiter {
  if (!g.__ipLimiter) {
    g.__ipLimiter = ipLimiter();
  }
  return g.__ipLimiter;
}

export function getSessionLimiter(): RateLimiter {
  if (!g.__sessionLimiter) {
    g.__sessionLimiter = sessionLimiter();
  }
  return g.__sessionLimiter;
}

export function getSttLimiter(): RateLimiter {
  if (!g.__sttLimiter) {
    g.__sttLimiter = sttLimiter();
  }
  return g.__sttLimiter;
}

/**
 * Where the planner service reaches the Go gateway from the server side
 * (PRD §8.2). `PLATFORM10_API_URL` wins when set; otherwise falls back to the
 * browser-facing base, then localhost for local dev.
 */
export function apiBase(env: Record<string, string | undefined> = process.env): string {
  return env.PLATFORM10_API_URL ?? env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8090";
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstHop = forwarded.split(",")[0]?.trim();
    if (firstHop) return firstHop;
  }
  return "local";
}

export function envelope(
  status: number,
  message: string,
  recovery: string,
  retryAfter?: number,
): Response {
  const body: { message: string; recovery: string; retryAfter?: number } = {
    message,
    recovery,
  };
  if (retryAfter !== undefined) {
    body.retryAfter = retryAfter;
  }

  const headers = new Headers({
    "content-type": "application/json",
  });
  if (retryAfter !== undefined) {
    headers.set("retry-after", String(retryAfter));
  }

  return new Response(JSON.stringify(body), {
    status,
    headers,
  });
}
