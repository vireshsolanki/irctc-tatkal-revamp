// The turn pipeline (PRD §8.3 step 3, build notes §3): rate limit → PII-redact →
// classify → extract slots → required-slot gate → data-slots → ask/confirm
// short-circuit → tool loop → grounded propose_plan → persist. Every hard rule
// (tomorrow-only, ask-never-guess, no tool sees a date) is enforced by the files
// this pipeline composes (journey-date.ts, guards.ts, tools.ts, grounding.ts);
// this file only sequences them and turns the result into a UI message stream.
import { randomUUID } from "node:crypto";
import {
  convertToModelMessages,
  isStepCount,
  streamText,
  toUIMessageStream,
  type LanguageModel,
  type UIMessageStreamWriter,
} from "ai";
import { z } from "zod";
import { t } from "@/i18n";
import { StationHitSchema, TOOL_NAMES, type Extraction, type Language, type Slots, type StationHit } from "./schemas";
import { journeyDate, journeyLabel } from "./journey-date";
import { applyGate, confirmSlots, type GateDependencies, type GateResult } from "./guards";
import { redact } from "./pii";
import { classifyTurn } from "./turn-type";
import { extractSlots, emptyExtraction } from "./extraction";
import { createPlannerTools, type ToolContext, type ToolTrace } from "./tools";
import { plannerModel, reasoningOptions } from "./model";
import { buildSystemPrompt } from "./prompts/planner.v1";
import { writeTextPart } from "./mock-stream";
import { isTextPart, type PlannerUIMessage } from "./stream-parts";
import type { SessionRecord, SessionStore, TurnRecord } from "./session-store";
import {
  RateLimited,
  apiBase as defaultApiBase,
  getIpLimiter,
  getSessionLimiter,
  getSessionStore,
} from "./runtime";
import type { RateLimiter } from "./rate-limit";

export interface RunTurnDeps {
  model?: LanguageModel;
  apiBase?: string;
  fetchImpl?: typeof fetch;
  sessionStore?: SessionStore;
  sessionLimiter?: RateLimiter;
  ipLimiter?: RateLimiter;
  /**
   * Set by chat/route.ts once it has already run {@link checkTurnRateLimit}
   * synchronously, before opening the SSE stream (so a RateLimited throw can
   * still become an HTTP 429 instead of a broken stream — see route.ts).
   * Direct callers (the eval route, tests) leave this unset so runTurn's own
   * check is the only one that runs.
   */
  skipRateLimit?: boolean;
}

export interface RunTurnInput {
  session: SessionRecord;
  messages: PlannerUIMessage[];
  language: Language;
  /** Epoch ms. The request body's ISO override when present, else Date.now(). */
  now: number;
  confirm?: boolean;
  ip: string;
  deps?: RunTurnDeps;
}

/**
 * Rate-limit gate (PRD §8.3 step 1): session 20/10 min, IP 60/10 min. Both
 * buckets are always charged (a turn costs one token from each), independent
 * of which one is exhausted first. Exported so chat/route.ts can run it
 * eagerly, before the SSE response is opened, to produce a real HTTP 429 —
 * see the `skipRateLimit` note above.
 */
export function checkTurnRateLimit(
  session: Pick<SessionRecord, "id">,
  ip: string,
  deps?: Pick<RunTurnDeps, "sessionLimiter" | "ipLimiter">,
): void {
  const sessionLimiter = deps?.sessionLimiter ?? getSessionLimiter();
  const ipLimiter = deps?.ipLimiter ?? getIpLimiter();
  const sessionResult = sessionLimiter.allow(session.id);
  const ipResult = ipLimiter.allow(ip);
  if (!sessionResult.allowed) {
    throw new RateLimited(sessionResult.retryAfterSec, "session");
  }
  if (!ipResult.allowed) {
    throw new RateLimited(ipResult.retryAfterSec, "ip");
  }
}

/** Script the reply text is written in — what the eval route reports as `replyScript`. */
export function detectReplyScript(text: string): "latin" | "devanagari" | "gujarati" {
  if (/[ऀ-ॿ]/.test(text)) return "devanagari";
  if (/[઀-૿]/.test(text)) return "gujarati";
  return "latin";
}

const TOMORROW_PREFIX: Record<Language, RegExp> = {
  en: /^Tomorrow\s*·\s*/i,
  hi: /^कल\s*·\s*/,
  gu: /^કાલે\s*·\s*/,
};

/** The date chip label already says "tomorrow"; the read-back template says it
 * too ("tomorrow {date}"), so drop the duplicate prefix before interpolating. */
function shortDateLabel(label: string, language: Language): string {
  return label.replace(TOMORROW_PREFIX[language] ?? TOMORROW_PREFIX.en, "");
}

const NOTE_LOCALE: Record<Language, string> = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };

/** Formats the day named in `date.requested` for note.otherDay's `{day}` param.
 * Falls back to the raw matched phrase (e.g. "agle somvar") when no iso was
 * resolved, or if Intl can't format it — either way this never blocks the turn. */
function formatRequestedDayLabel(requested: Slots["date"]["requested"], language: Language): string {
  if (!requested) return "";
  if (!requested.iso) return requested.text;
  try {
    const [y, m, d] = requested.iso.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return new Intl.DateTimeFormat(NOTE_LOCALE[language] ?? "en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return requested.text;
  }
}

function buildAskText(gate: GateResult, language: Language): string {
  const question = gate.questionKey ? t(language, gate.questionKey) : "";
  if (!gate.noteKey) return question;
  const day = formatRequestedDayLabel(gate.slots.date.requested, language);
  return `${t(language, gate.noteKey, { day })} ${question}`.trim();
}

/** Mirrors ReadBackBar.tsx's client-side computation so the streamed chat text
 * and the read-back chip say the same thing. */
function buildReadbackText(slots: Slots, language: Language): string {
  const from = slots.from?.code || slots.from?.query || "";
  const to = slots.to?.code || slots.to?.query || "";
  const classLabel = slots.classCode ? t(language, `class.${slots.classCode}`) : "";
  const passengers =
    slots.passengers === 1
      ? t(language, "common.passengers.one", { count: 1 })
      : t(language, "common.passengers.many", { count: slots.passengers });
  const date = shortDateLabel(slots.date.label, language);
  return t(language, "readback.prompt", { from, to, date, classLabel, passengers });
}

const FALLBACK_ERROR_TEXT = "The planner hit a problem. Use Quick mode to book.";

/** t()'s dictionaries may not carry "error.agent" yet (i18n is owned by another
 * package); this guards against t()'s own key-echo fallback so the person
 * never sees the literal string "error.agent". */
function errorText(language: Language): string {
  const msg = t(language, "error.agent");
  return msg === "error.agent" ? FALLBACK_ERROR_TEXT : msg;
}

/** GET /api/stations?q= mapped to StationHit[] (guards.ts's resolveStation
 * dependency). Mirrors tools.ts's own search_stations tool: same 1 s timeout,
 * same tolerant `{stations: [...]}` / bare-array response shape, never throws. */
async function resolveStation(query: string, apiBaseUrl: string, fetchImpl: typeof fetch): Promise<StationHit[]> {
  try {
    const url = `${apiBaseUrl}/api/stations?q=${encodeURIComponent(query)}`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(1000) });
    if (!res.ok) return [];
    const json = await res.json();
    const raw = Array.isArray(json) ? json : (json as { stations?: unknown })?.stations;
    const parsed = z.array(StationHitSchema).safeParse(raw);
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** Plain text of the most recent user message, used both to pick a mock-mode
 * fixture scenario (chat/route.ts) and as this turn's raw input (below). */
export function lastUserText(messages: PlannerUIMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.role !== "user") continue;
    return message.parts
      .filter(isTextPart)
      .map((part) => part.text)
      .join(" ")
      .trim();
  }
  return "";
}

/**
 * Runs one turn of the planner: rate limit, redact, classify, extract, gate,
 * then either ask/confirm (zero tool calls) or run the grounded tool loop.
 * Writes UI message chunks to `writer` and persists the turn to the session
 * store; never leaves the stream in a broken state — a failure once the model
 * call has started is caught and turned into a plain-text apology instead.
 */
export async function runTurn(input: RunTurnInput, writer: UIMessageStreamWriter<PlannerUIMessage>): Promise<void> {
  const { session, messages, language, now, confirm } = input;
  const deps = input.deps ?? {};
  const startedAt = Date.now();
  const turnId = randomUUID();

  if (!deps.skipRateLimit) {
    checkTurnRateLimit(session, input.ip, deps);
  }

  const sessionStore = deps.sessionStore ?? getSessionStore();
  const apiBaseUrl = deps.apiBase ?? defaultApiBase();
  const fetchImpl = deps.fetchImpl ?? fetch;
  const model = deps.model ?? plannerModel;

  writer.write({ type: "message-metadata", messageMetadata: { language, sessionId: session.id, turnId } });

  const rawText = lastUserText(messages);
  const { text: redactedText } = redact(rawText);

  // A pure acknowledgement ("yes"/"haan"/...) carries no new trip information,
  // so extraction is skipped entirely (build notes §3: "skip on a pure confirm").
  const turnType = classifyTurn(redactedText, session);
  const isPureConfirmUtterance = turnType === "confirm";
  const priorNeedsConfirm = session.slots?.needsConfirm === true;
  // Only a confirmed turn proceeds past the read-back (PRD §8.3 step "read-back
  // gate"): an explicit body flag, or a rule-based confirm word following a
  // read-back the previous turn already showed.
  const bypassConfirm = confirm === true || (isPureConfirmUtterance && priorNeedsConfirm);

  const extraction: Extraction = isPureConfirmUtterance
    ? emptyExtraction()
    : await extractSlots({ model, text: redactedText, language, previousSlots: session.slots });

  const gateDeps: GateDependencies = {
    now,
    language,
    resolveStation: (query) => resolveStation(query, apiBaseUrl, fetchImpl),
  };

  let gate = await applyGate(extraction, session.slots, gateDeps);
  if (bypassConfirm && gate.action === "confirm") {
    gate = { ...gate, action: "search", slots: confirmSlots(gate.slots) };
  }

  writer.write({ type: "data-slots", id: turnId, data: gate.slots });

  async function persist(extra: Partial<Pick<TurnRecord, "toolCalls" | "usage" | "counters">> = {}): Promise<void> {
    const turn: TurnRecord = {
      turnId,
      at: startedAt,
      role: "user",
      text: redactedText,
      slots: gate.slots,
      ms: Date.now() - startedAt,
      ...extra,
    };
    await sessionStore.appendTurn(session.id, turn);
    await sessionStore.updateSlots(session.id, gate.slots);
  }

  // "ask": required slot missing — one templated question, persist, stop. Zero tool calls.
  if (gate.action === "ask") {
    writeTextPart(writer, `${turnId}-text`, buildAskText(gate, language));
    await persist();
    return;
  }

  // "confirm": slots complete but not yet confirmed — read-back only, no tool calls.
  if (gate.action === "confirm") {
    if (gate.noteKey) {
      const day = formatRequestedDayLabel(gate.slots.date.requested, language);
      writer.write({ type: "data-notice", id: `${turnId}-notice`, data: { key: gate.noteKey, params: { day } } });
    }
    writeTextPart(writer, `${turnId}-text`, buildReadbackText(gate.slots, language));
    await persist();
    return;
  }

  // "search": slots complete and confirmed — run the grounded tool loop.
  if (gate.noteKey) {
    const day = formatRequestedDayLabel(gate.slots.date.requested, language);
    writer.write({ type: "data-notice", id: `${turnId}-notice`, data: { key: gate.noteKey, params: { day } } });
  }

  const trace: ToolTrace[] = [];
  const results = new Map<string, unknown>();
  const ctx: ToolContext = {
    now,
    sessionId: session.id,
    apiBase: apiBaseUrl,
    slots: gate.slots,
    trace,
    fetchImpl,
    results,
  };
  const tools = createPlannerTools(ctx);
  const journeyIso = journeyDate(now);
  const journeyLabelStr = journeyLabel(journeyIso, language);

  try {
    const modelMessages = await convertToModelMessages(messages, { tools });
    const result = streamText({
      model,
      system: buildSystemPrompt({ journeyDate: journeyIso, journeyLabel: journeyLabelStr, language, slots: gate.slots }),
      messages: modelMessages,
      tools,
      stopWhen: isStepCount(8),
      activeTools: TOOL_NAMES,
      // Step budget exhaustion (build notes §3 step 5): force the final step to
      // only call propose_plan, so an 8-step run still ends with a clean proposal.
      prepareStep: ({ stepNumber }) => (stepNumber >= 7 ? { activeTools: ["propose_plan"] as const } : undefined),
      maxOutputTokens: 2048,
      providerOptions: reasoningOptions("medium"),
    });

    writer.merge(toUIMessageStream<typeof tools, PlannerUIMessage>({ stream: result.stream, tools }));

    // .usage "automatically consumes the stream" (it resolves once every step,
    // including tool execution, has finished) — awaiting it is how we know the
    // merged stream above is done before persisting the finished turn.
    const usage = await result.usage;

    // A thrown exception isn't the only way this turn can come up empty: the
    // model can also spend its whole step budget on propose_plan tool calls
    // that never validate against PlanProposalSchema (observed live — the
    // AI SDK reports those as in-stream tool-input-error/tool-output-error
    // parts, not a rejected promise). tools.ts's propose_plan only records a
    // trace entry once its `execute` actually runs, so an empty trace here
    // means no grounded proposal ever reached the UI — apologise rather than
    // end the turn with nothing but failed tool attempts on screen.
    const proposedSuccessfully = trace.some((t) => t.name === "propose_plan" && t.status === "ok");
    if (!proposedSuccessfully) {
      writeTextPart(writer, `${turnId}-error`, errorText(language));
    }

    await persist({
      ...(trace.length > 0 ? { toolCalls: trace } : {}),
      usage: { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens },
      ...(ctx.groundingStripped && ctx.groundingStripped.length > 0
        ? { counters: { groundingRejections: ctx.groundingStripped.length } }
        : {}),
    });
  } catch {
    // A failure once the model call has started (network error, upstream 5xx,
    // ...) must not leave a broken stream — apologise in-band instead.
    writeTextPart(writer, `${turnId}-error`, errorText(language));
    await persist({
      ...(trace.length > 0 ? { toolCalls: trace } : {}),
      ...(ctx.groundingStripped && ctx.groundingStripped.length > 0
        ? { counters: { groundingRejections: ctx.groundingStripped.length } }
        : {}),
    });
  }
}
