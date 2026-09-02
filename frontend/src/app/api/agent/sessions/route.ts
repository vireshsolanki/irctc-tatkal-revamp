import { isLanguage } from "@/lib/language";
import { clientIp, envelope, getIpLimiter, getSessionStore, SESSION_COOKIE } from "@/agent/runtime";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const ip = clientIp(request);
  const limiter = getIpLimiter().allow(ip);
  if (!limiter.allowed) {
    return envelope(
      429,
      "Too many requests.",
      "Please wait before starting another session.",
      limiter.retryAfterSec,
    );
  }

  let body: { language?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    // Optional or empty body falls back to default
  }

  const language = isLanguage(body?.language) ? body.language : "en";
  const store = getSessionStore();
  const session = await store.create(language);

  return new Response(
    JSON.stringify({ sessionId: session.id, language: session.language }),
    {
      status: 200,
      headers: {
        "content-type": "application/json",
        "set-cookie": `${SESSION_COOKIE}=${session.id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`,
      },
    },
  );
}
