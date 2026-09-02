import * as path from "node:path";
import { JsonlSessionStore, MemorySessionStore, type SessionStore } from "./session-store";
import { ipLimiter, sessionLimiter, type RateLimiter } from "./rate-limit";

export const SESSION_COOKIE = "p10_session";

interface GlobalWithSingletons {
  __sessionStore?: SessionStore;
  __ipLimiter?: RateLimiter;
  __sessionLimiter?: RateLimiter;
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
