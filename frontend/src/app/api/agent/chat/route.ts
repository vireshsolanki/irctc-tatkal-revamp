// POST /api/agent/chat (PRD §6.2, build notes §3). Validates the body, resolves
// the session, then picks one of three paths: disabled/no-key → 503, AGENT_MOCK=1
// → fixture parts (mock-stream.ts), otherwise the real pipeline (pipeline.ts)
// streamed as an AI SDK v7 UI message response. The rate-limit gate is checked
// here, synchronously, before the SSE stream opens — a RateLimited thrown from
// deep inside an already-open stream can only become a broken stream, not an
// HTTP 429, so runTurn is told (`skipRateLimit`) not to check a second time.
//
// `handleChat` takes its environment, model and rate limiters as injectable
// deps (mirroring src/app/api/stt/transcribe/route.ts's handleTranscribe) so
// tests can exercise every branch (503/mock/429/real) without real env vars,
// a live Sarvam key, or waiting out the rate limiter's window.
import { z } from "zod";
import { createUIMessageStream, createUIMessageStreamResponse, type LanguageModel } from "ai";
import { LanguageSchema } from "@/agent/schemas";
import { clientIp, envelope, getSessionStore, RateLimited } from "@/agent/runtime";
import { checkTurnRateLimit, lastUserText, runTurn } from "@/agent/pipeline";
import { mockScenarioFor, writeFixtureParts } from "@/agent/mock-stream";
import type { RateLimiter } from "@/agent/rate-limit";
import type { SessionStore } from "@/agent/session-store";
import type { PlannerUIMessage } from "@/agent/stream-parts";

export const runtime = "nodejs";
export const maxDuration = 60;

// UI message parts are a large discriminated union (text/data-*/tool-*/...);
// validated loosely here (shape, not every part variant) and trusted from
// there — the same posture the AI SDK's own transport takes on the wire.
const MessageSchema = z
  .object({
    id: z.string().optional(),
    role: z.enum(["user", "assistant", "system"]),
    parts: z.array(z.unknown()),
    metadata: z.unknown().optional(),
  })
  .passthrough();

const ChatBodySchema = z.object({
  sessionId: z.string().min(1),
  language: LanguageSchema,
  /** Dev/demo clock override (ISO), same semantics as `?now=` elsewhere. */
  now: z.string().optional(),
  confirm: z.boolean().optional(),
  messages: z.array(MessageSchema).min(1),
});

export interface ChatRouteDeps {
  env?: Record<string, string | undefined>;
  sessionStore?: SessionStore;
  sessionLimiter?: RateLimiter;
  ipLimiter?: RateLimiter;
  model?: LanguageModel;
  fetchImpl?: typeof fetch;
  apiBase?: string;
}

export async function handleChat(request: Request, deps: ChatRouteDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return envelope(400, "That request could not be read.", "Reload the planner and try again.");
  }

  const parsed = ChatBodySchema.safeParse(raw);
  if (!parsed.success) {
    return envelope(400, "That request could not be read.", "Reload the planner and try again.");
  }
  const body = parsed.data;
  const messages = body.messages as unknown as PlannerUIMessage[];

  if (env.AGENT_DISABLED === "1") {
    return envelope(503, "The planner is busy.", "Use Quick mode to book without the helper.");
  }

  const sessionStore = deps.sessionStore ?? getSessionStore();
  const session = await sessionStore.get(body.sessionId);
  if (!session) {
    return envelope(404, "This planner session could not be found.", "Start a new plan from the home page.");
  }

  const mock = env.AGENT_MOCK === "1";
  const hasKey = Boolean(env.SARVAM_API_KEY);

  if (!hasKey && !mock) {
    return envelope(503, "The planner is busy.", "Use Quick mode to book without the helper.");
  }

  if (mock) {
    const scenario = mockScenarioFor(lastUserText(messages), session.slots);
    const stream = createUIMessageStream<PlannerUIMessage>({
      execute: async ({ writer }) => {
        await writeFixtureParts(writer, scenario, body.language);
      },
    });
    return createUIMessageStreamResponse({ stream });
  }

  const ip = clientIp(request);
  try {
    checkTurnRateLimit(session, ip, { sessionLimiter: deps.sessionLimiter, ipLimiter: deps.ipLimiter });
  } catch (err) {
    if (err instanceof RateLimited) {
      return envelope(429, "Too many requests.", "Wait a minute and try again.", err.retryAfterSec);
    }
    throw err;
  }

  const now = body.now ? Date.parse(body.now) : Date.now();

  const stream = createUIMessageStream<PlannerUIMessage>({
    execute: ({ writer }) =>
      runTurn(
        {
          session,
          messages,
          language: body.language,
          now,
          confirm: body.confirm,
          ip,
          deps: {
            // Already checked above, synchronously, before this stream opened.
            skipRateLimit: true,
            sessionStore,
            sessionLimiter: deps.sessionLimiter,
            ipLimiter: deps.ipLimiter,
            model: deps.model,
            fetchImpl: deps.fetchImpl,
            apiBase: deps.apiBase,
          },
        },
        writer,
      ),
    onError: (error) => {
      // Never leak upstream error details (or anything from process.env) to the client.
      console.error("agent chat stream error", error);
      return "The planner hit a problem.";
    },
  });

  return createUIMessageStreamResponse({ stream });
}

export const POST = (request: Request) => handleChat(request);
