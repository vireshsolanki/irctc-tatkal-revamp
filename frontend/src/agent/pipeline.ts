import { randomUUID } from "node:crypto";
import type { LanguageModel, UIMessageStreamWriter } from "ai";
import { z } from "zod";
import { t, hasKey } from "@/i18n";
import {
  StationHitSchema,
  type Language,
  type Slots,
  type StationHit,
} from "./schemas";
import { applyGate, type GateResult } from "./guards";
import { redact } from "./pii";
import { classifyTurn } from "./turn-type";
import { createPlannerTools, type ToolContext, type ToolTrace } from "./tools";
import { narrateProposal } from "./narration";
import { plannerModel } from "./model";
import { writeTextPart } from "./mock-stream";
import { isTextPart, type PlannerUIMessage } from "./stream-parts";
import type { SessionRecord, SessionStore } from "./session-store";
import {
  RateLimited,
  apiBase as defaultApiBase,
  getIpLimiter,
  getSessionLimiter,
  getSessionStore,
} from "./runtime";
import type { RateLimiter } from "./rate-limit";
import { converse } from "./conversation";
import { runSearchChain } from "./chain";
import { suggestionsFor } from "./suggestions";

export interface RunTurnDeps {
  model?: LanguageModel;
  apiBase?: string;
  fetchImpl?: typeof fetch;
  sessionStore?: SessionStore;
  sessionLimiter?: RateLimiter;
  ipLimiter?: RateLimiter;
  skipRateLimit?: boolean;
}

export interface RunTurnInput {
  session: SessionRecord;
  messages: PlannerUIMessage[];
  language: Language;
  /** Epoch ms. The request body's ISO override when present, else Date.now(). */
  now: number;
  ip: string;
  deps?: RunTurnDeps;
}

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

export function detectReplyScript(text: string): "latin" | "devanagari" | "gujarati" {
  if (/[ऀ-ॿ]/.test(text)) return "devanagari";
  if (/[઀-૿]/.test(text)) return "gujarati";
  return "latin";
}

export type ReplyHint = "latin-hindi" | "latin-gujarati" | "default";

export function computeReplyHint(language: Language, text: string): ReplyHint {
  if (language === "hi" && !/[\u0900-\u097F]/.test(text)) {
    return "latin-hindi";
  }
  if (language === "gu" && !/[\u0A80-\u0AFF]/.test(text)) {
    return "latin-gujarati";
  }
  return "default";
}

export function tKey(language: Language, key: string, replyHint?: string): string {
  if (replyHint && replyHint.startsWith("latin-")) {
    const latinKey = `${key}.latin`;
    if (hasKey(language, latinKey)) {
      return latinKey;
    }
  }
  return key;
}

const NOTE_LOCALE: Record<Language, string> = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };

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

function buildAskText(gate: GateResult, language: Language, replyHint?: string): string {
  const questionKey = gate.questionKey ? tKey(language, gate.questionKey, replyHint) : "";
  const question = questionKey ? t(language, questionKey) : "";
  if (!gate.noteKey) return question;
  const day = formatRequestedDayLabel(gate.slots.date.requested, language);
  const noteKey = tKey(language, gate.noteKey, replyHint);
  return `${t(language, noteKey, { day })} ${question}`.trim();
}

const FALLBACK_ERROR_TEXT = "The planner hit a problem. Use Quick mode to book.";

function errorText(language: Language, replyHint?: string): string {
  const key = tKey(language, "error.agent", replyHint);
  const msg = t(language, key);
  return msg === key ? FALLBACK_ERROR_TEXT : msg;
}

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

export async function runTurn(input: RunTurnInput, writer: UIMessageStreamWriter<PlannerUIMessage>): Promise<void> {
  const { session, messages, language, now } = input;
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

  writer.write({
    type: "message-metadata",
    messageMetadata: { language, sessionId: session.id, turnId, at: startedAt },
  });

  const rawText = lastUserText(messages);
  const { text: redactedText } = redact(rawText);
  const replyHint = computeReplyHint(language, redactedText);

  try {
    // 2. Train numbers allowed for narration filtering from session.context?.digest
    const allowed = new Set<string>();
    if (session.context?.digest) {
      for (const c of session.context.digest.candidates) {
        allowed.add(c.trainNumber);
      }
      for (const o of session.context.digest.others) {
        allowed.add(o.trainNumber);
      }
    }

    // 3. Converse streams text
    const convResult = await converse({
      model,
      language,
      now,
      session,
      messages,
      writer,
      textId: `${turnId}-text`,
      allowedTrainNumbers: allowed,
    });

    // 4. If no tool call
    if (!convResult.toolCall) {
      const isGreeting = classifyTurn(redactedText, null) === "greeting";
      let replyText = convResult.text;

      if (!replyText && !convResult.failed) {
        replyText = isGreeting
          ? t(language, tKey(language, "greeting.text", replyHint))
          : t(language, tKey(language, "chat.fallback", replyHint));
        writeTextPart(writer, `${turnId}-text`, replyText);
      } else if (convResult.failed) {
        replyText = errorText(language, replyHint);
        writeTextPart(writer, `${turnId}-error`, replyText);
      }

      const outcome = isGreeting ? "greeting" : "chat";
      writer.write({
        type: "data-suggestions",
        id: `${turnId}-suggestions`,
        data: { items: suggestionsFor(outcome, language) },
      });

      await sessionStore.appendTurn(session.id, {
        turnId,
        at: startedAt,
        role: "user",
        text: redactedText,
        ms: Date.now() - startedAt,
      });

      await sessionStore.appendTurn(session.id, {
        turnId: `${turnId}-assistant`,
        at: Date.now(),
        role: "assistant",
        text: replyText,
        usage: convResult.usage,
        ms: Date.now() - startedAt,
      });

      return;
    }

    // 5. If tool call (plan_trains)
    const toolCallId = randomUUID();
    writer.write({ type: "tool-input-start", toolCallId, toolName: "plan_trains" });
    writer.write({
      type: "tool-input-available",
      toolCallId,
      toolName: "plan_trains",
      input: convResult.toolCall,
    });

    const userTexts: string[] = [];
    for (const t of session.turns) {
      if (t.role === "user" && t.text) userTexts.push(t.text);
    }
    for (const m of messages) {
      if (m.role === "user") {
        const txt = m.parts.filter(isTextPart).map((p) => p.text).join(" ").trim();
        if (txt) userTexts.push(txt);
      }
    }

    const previousSlots = session.slots ?? session.context?.slots;
    const gateResult = await applyGate(convResult.toolCall, previousSlots, {
      now,
      language,
      resolveStation: (query) => resolveStation(query, apiBaseUrl, fetchImpl),
      userTexts,
    });

    writer.write({ type: "data-slots", id: turnId, data: gateResult.slots });

    if (gateResult.action === "ask") {
      writer.write({
        type: "data-status",
        id: `${turnId}-status-asking`,
        data: { phase: "asking" },
      });
      writer.write({
        type: "tool-output-available",
        toolCallId,
        output: { status: "asking", missing: gateResult.slots.missing },
      });

      const askText = buildAskText(gateResult, language, replyHint);
      writeTextPart(writer, `${turnId}-text`, askText);

      writer.write({
        type: "data-suggestions",
        id: `${turnId}-suggestions`,
        data: { items: suggestionsFor("ask", language, gateResult.slots) },
      });

      await sessionStore.updateSlots(session.id, gateResult.slots);
      await sessionStore.appendTurn(session.id, {
        turnId,
        at: startedAt,
        role: "user",
        text: redactedText,
        slots: gateResult.slots,
        toolCalls: [{ name: "plan_trains", ms: Date.now() - startedAt, status: "ok" }],
        ms: Date.now() - startedAt,
      });
      await sessionStore.appendTurn(session.id, {
        turnId: `${turnId}-assistant`,
        at: Date.now(),
        role: "assistant",
        text: askText,
        ms: Date.now() - startedAt,
      });
      return;
    }

    if (gateResult.action === "unknown_station") {
      writer.write({
        type: "data-status",
        id: `${turnId}-status-not-found`,
        data: { phase: "not_found" },
      });
      writer.write({
        type: "tool-output-available",
        toolCallId,
        output: { status: "not_found" },
      });

      const unknownSlot = gateResult.unknown?.[0] ?? "to";
      const unknownQuery = (unknownSlot === "from" ? gateResult.slots.from?.query : gateResult.slots.to?.query) || "";
      const unknownKey = tKey(language, "ask.unknownStation", replyHint);
      const unknownText = t(language, unknownKey, { query: unknownQuery });
      writeTextPart(writer, `${turnId}-text`, unknownText);

      writer.write({
        type: "data-suggestions",
        id: `${turnId}-suggestions`,
        data: { items: suggestionsFor("not_found", language, gateResult.slots) },
      });

      await sessionStore.updateSlots(session.id, gateResult.slots);
      await sessionStore.appendTurn(session.id, {
        turnId,
        at: startedAt,
        role: "user",
        text: redactedText,
        slots: gateResult.slots,
        toolCalls: [{ name: "plan_trains", ms: Date.now() - startedAt, status: "ok" }],
        ms: Date.now() - startedAt,
      });
      await sessionStore.appendTurn(session.id, {
        turnId: `${turnId}-assistant`,
        at: Date.now(),
        role: "assistant",
        text: unknownText,
        ms: Date.now() - startedAt,
      });
      return;
    }

    // action === "search"
    if (gateResult.noteKey) {
      const day = formatRequestedDayLabel(gateResult.slots.date.requested, language);
      writer.write({
        type: "data-notice",
        id: `${turnId}-notice`,
        data: { key: gateResult.noteKey, params: { day } },
      });
    }

    writer.write({
      type: "tool-output-available",
      toolCallId,
      output: { status: "searching" },
    });

    const toolDate = {
      iso: gateResult.slots.date.iso,
      label: gateResult.slots.date.label,
      locked: true as const,
    };
    const toolSlots: Slots = {
      ...gateResult.slots,
      date: toolDate,
    };

    const trace: ToolTrace[] = [
      { name: "plan_trains", ms: Date.now() - startedAt, status: "ok" },
    ];
    const results = new Map<string, unknown>();
    const ctx: ToolContext = {
      now,
      sessionId: session.id,
      apiBase: apiBaseUrl,
      slots: toolSlots,
      trace,
      fetchImpl,
      results,
    };
    const tools = createPlannerTools(ctx);

    const { proposal, trains, digest } = await runSearchChain({
      tools,
      slots: toolSlots,
      stations: gateResult.stations,
      model,
      language,
      now,
      writer,
      turnId,
    });

    let assistantText = "";

    if (proposal.status === "found" && proposal.candidates.length > 0) {
      const narration = await narrateProposal(
        {
          model,
          proposal,
          digest,
          trains,
          language,
          now,
          replyHint,
          fetchImpl,
        },
        writer,
        `${turnId}-text`,
      );
      assistantText = narration.text;
    } else {
      assistantText = t(language, tKey(language, "summary.notFound", replyHint));
      writeTextPart(writer, `${turnId}-text`, assistantText);
    }

    const outcome = proposal.status === "found" && proposal.candidates.length > 0 ? "found" : "not_found";
    writer.write({
      type: "data-suggestions",
      id: `${turnId}-suggestions`,
      data: { items: suggestionsFor(outcome, language, gateResult.slots) },
    });

    await sessionStore.updateContext(session.id, {
      slots: gateResult.slots,
      digest,
      updatedAt: Date.now(),
    });
    await sessionStore.updateSlots(session.id, gateResult.slots);

    await sessionStore.appendTurn(session.id, {
      turnId,
      at: startedAt,
      role: "user",
      text: redactedText,
      slots: gateResult.slots,
      toolCalls: trace,
      ms: Date.now() - startedAt,
    });
    await sessionStore.appendTurn(session.id, {
      turnId: `${turnId}-assistant`,
      at: Date.now(),
      role: "assistant",
      text: assistantText,
      toolCalls: trace,
      ms: Date.now() - startedAt,
    });
  } catch {
    writeTextPart(writer, `${turnId}-error`, errorText(language, replyHint));
    await sessionStore.appendTurn(session.id, {
      turnId,
      at: startedAt,
      role: "user",
      text: redactedText,
      ms: Date.now() - startedAt,
    });
  }
}
