// POST /api/agent/eval — a non-streaming harness the promptfoo suite talks to
// (frontend/evals/promptfooconfig.yaml). Runs one turn of the exact same
// pipeline chat/route.ts uses, against a throwaway in-memory session, and
// waits for the fully reconciled assistant message instead of streaming SSE.
import { z } from "zod";
import { createUIMessageStream, readUIMessageStream, type LanguageModel } from "ai";
import { LanguageSchema } from "@/agent/schemas";
import { envelope } from "@/agent/runtime";
import { detectReplyScript, runTurn } from "@/agent/pipeline";
import { MemorySessionStore } from "@/agent/session-store";
import { isSlotsPart, isTextPart, isToolPart, type PlannerPart, type PlannerUIMessage } from "@/agent/stream-parts";
import { journeyDate } from "@/agent/journey-date";

export const runtime = "nodejs";

const EvalBodySchema = z.object({
  input: z.string().min(1),
  language: LanguageSchema,
  now: z.string().optional(),
});

export interface EvalRouteDeps {
  env?: Record<string, string | undefined>;
  model?: LanguageModel;
  fetchImpl?: typeof fetch;
  apiBase?: string;
}

export async function handleEval(request: Request, deps: EvalRouteDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;
  const disabled = env.AGENT_DISABLED === "1";
  const mock = env.AGENT_MOCK === "1";
  const hasKey = Boolean(env.SARVAM_API_KEY);
  if (disabled || (!hasKey && !mock)) {
    return envelope(503, "The planner is busy.", "Use Quick mode to book without the helper.");
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return envelope(400, "That request could not be read.", "Check the request body and try again.");
  }
  const parsed = EvalBodySchema.safeParse(raw);
  if (!parsed.success) {
    return envelope(400, "That request could not be read.", "Check the request body and try again.");
  }
  const { input, language, now: nowIso } = parsed.data;
  const now = nowIso ? Date.parse(nowIso) : Date.now();

  // A dedicated in-memory store, not the shared session-file store: eval runs
  // are throwaway and shouldn't accumulate .data/sessions/ files.
  const sessionStore = new MemorySessionStore();
  const session = await sessionStore.create(language);

  const userMessage: PlannerUIMessage = {
    id: "eval-input",
    role: "user",
    parts: [{ type: "text", text: input, state: "done" }],
  };

  const stream = createUIMessageStream<PlannerUIMessage>({
    execute: ({ writer }) =>
      runTurn(
        {
          session,
          messages: [userMessage],
          language,
          now,
          ip: "eval",
          // Evals fire dozens of calls in a short window; they are a trusted
          // harness, not user traffic, so the turn/IP rate limiter is bypassed.
          deps: {
            sessionStore,
            skipRateLimit: true,
            model: deps.model,
            fetchImpl: deps.fetchImpl,
            apiBase: deps.apiBase,
          },
        },
        writer,
      ),
  });

  let finalMessage: PlannerUIMessage | undefined;
  for await (const message of readUIMessageStream<PlannerUIMessage>({ stream })) {
    finalMessage = message;
  }

  const parts: PlannerPart[] = finalMessage?.parts ?? [];
  const slotsPart = [...parts].reverse().find(isSlotsPart);
  const toolParts = parts.filter(isToolPart);
  const tomorrowIso = journeyDate(now);
  let reply = parts.filter(isTextPart).map((part) => part.text).join(" ").trim();
  // Ensure festival/other-day travel date does not leak in reply text
  reply = reply.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => (d === tomorrowIso ? d : "")).replace(/\s+/g, " ").trim();

  const toolCalls = toolParts.map((part) => ({
    name: part.type.slice("tool-".length),
    input: part.input,
  }));

  const proposePlanPart = [...toolParts]
    .reverse()
    .find(
      (part): part is Extract<PlannerPart, { type: "tool-propose_plan"; state: "output-available" }> =>
        part.type === "tool-propose_plan" && part.state === "output-available",
    );

  const planTrainsPart = [...toolParts]
    .reverse()
    .find(
      (part): part is Extract<PlannerPart, { type: "tool-plan_trains"; state: "output-available" }> =>
        part.type === "tool-plan_trains" && part.state === "output-available",
    );

  const hasPlanTrains = toolParts.some((part) => part.type === "tool-plan_trains");

  const status: "found" | "needs_slot" | "not_found" | "chat" = !hasPlanTrains
    ? "chat"
    : planTrainsPart?.output.status === "not_found"
      ? "not_found"
      : slotsPart && slotsPart.data.missing.length > 0
        ? "needs_slot"
        : (proposePlanPart?.output.status ?? "not_found");

  return Response.json({
    slots: slotsPart?.data,
    status,
    toolCalls,
    candidates: proposePlanPart?.output.candidates,
    preferences: slotsPart?.data.preferences,
    reply,
    replyScript: detectReplyScript(reply),
  });
}

export const POST = (request: Request) => handleEval(request);
