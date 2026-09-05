import { z } from "zod";
import { isStepCount, streamText, tool, type LanguageModel, type UIMessageStreamWriter } from "ai";
import { journeyDate, journeyLabel } from "./journey-date";
import { PlanRequestSchema, type Language, type PlanRequest } from "./schemas";
import { isTextPart, type PlannerUIMessage } from "./stream-parts";
import type { SessionRecord } from "./session-store";
import { reasoningOptions } from "./model";
import { buildConversationPrompt } from "./prompts/planner.v2";
import { sanitizeNarration } from "./narration";
import { redact } from "./pii";

export const PlanTrainsToolSchema = PlanRequestSchema.extend({
  from: z.string().optional().describe("Origin station, city or code if mentioned; omit if traveller hasn't said where from"),
  to: z.string().optional().describe("Destination station, city or code if mentioned; omit if traveller hasn't said where to"),
});

export interface ConverseInput {
  model: LanguageModel;
  language: Language;
  now: number;
  session: SessionRecord;
  messages: PlannerUIMessage[];
  writer: UIMessageStreamWriter<PlannerUIMessage>;
  textId: string;
  allowedTrainNumbers: ReadonlySet<string>;
}

export interface ConverseResult {
  text: string;
  toolCall?: Partial<PlanRequest>;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
  failed?: boolean;
}

const INDIC_SCRIPT_RE = /[ऀ-ॿ઀-૿]/;

/** True when text contains Devanagari (Hindi) or Gujarati script characters. */
export function hasIndicScript(text: string): boolean {
  return INDIC_SCRIPT_RE.test(text);
}

function lastUserMessageText(messages: PlannerUIMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role !== "user") continue;
    return msg.parts.filter(isTextPart).map((p) => p.text).join(" ");
  }
  return "";
}

/** Splits on EN/HI/GU sentence-ending punctuation, keeping the punctuation. A period followed by a digit is not a terminator. */
export function splitSentences(text: string): string[] {
  const matches = text.match(/(?:(?:\.\d)|[^.!?।])+(?:(?:\.(?!\d))|[!?।])*/g);
  return matches ? matches.map((s) => s.trim()).filter(Boolean) : [];
}

export function splitStreamSentences(
  buffer: string,
  isEnd = false,
): { sentences: string[]; remainder: string } {
  const matches = buffer.match(/(?:(?:\.\d)|[^.!?।])+(?:(?:\.(?!\d))|[!?।])*/g);
  if (!matches || matches.length === 0) {
    return { sentences: [], remainder: buffer };
  }

  const sentences: string[] = [];
  let remainder = "";

  for (let i = 0; i < matches.length; i++) {
    const s = matches[i];
    const trimmed = s.trim();
    const hasTerminator = /[!?।]$/.test(trimmed) || (/\.(?!\d)/.test(trimmed) && trimmed.endsWith("."));
    const isPotentiallyIncompleteDecimal = !isEnd && i === matches.length - 1 && /\d\.$/.test(trimmed);

    if (hasTerminator && !isPotentiallyIncompleteDecimal) {
      sentences.push(s);
    } else {
      remainder = matches.slice(i).join("");
      break;
    }
  }

  return { sentences, remainder };
}

export async function converse(input: ConverseInput): Promise<ConverseResult> {
  const { model, language, now, session, messages, writer, textId, allowedTrainNumbers } = input;
  const isoDate = journeyDate(now);
  const label = journeyLabel(isoDate, language);

  const system = buildConversationPrompt({
    journeyDate: isoDate,
    journeyLabel: label,
    language,
    context: session.context,
  });

  // Extract text-only messages from client messages, skipping empty ones, keeping last 12
  const textMessages: Array<{ role: "user" | "assistant" | "system"; content: string }> = [];
  for (const msg of messages) {
    if (msg.role !== "user" && msg.role !== "assistant" && msg.role !== "system") continue;
    const text = msg.parts
      .filter(isTextPart)
      .map((p) => p.text)
      .join(" ")
      .trim();
    if (!text) continue;
    textMessages.push({ role: msg.role, content: text });
  }

  const history = textMessages.slice(-12);
  // Redact the last user message
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].role === "user") {
      history[i].content = redact(history[i].content).text;
      break;
    }
  }

  let textStarted = false;
  let emittedText = "";
  let buffer = "";
  let toolCall: Partial<PlanRequest> | undefined;
  let usage: { inputTokens?: number; outputTokens?: number } | undefined;

  function flushSentence(rawSentence: string): void {
    const sanitized = sanitizeNarration(rawSentence, allowedTrainNumbers, isoDate);
    if (sanitized) {
      if (!textStarted) {
        writer.write({ type: "text-start", id: textId });
        textStarted = true;
      }
      const chunk = emittedText.length > 0 ? " " + sanitized : sanitized;
      writer.write({ type: "text-delta", id: textId, delta: chunk });
      emittedText += (emittedText.length > 0 ? " " : "") + sanitized;
    }
  }

  function flushBuffer(): void {
    if (buffer.trim()) {
      const sentences = splitSentences(buffer);
      if (sentences.length > 0) {
        for (const s of sentences) {
          flushSentence(s);
        }
      } else {
        flushSentence(buffer);
      }
      buffer = "";
    }
    if (textStarted) {
      writer.write({ type: "text-end", id: textId });
    }
  }

  try {
    const abortSignal = AbortSignal.timeout(20_000);
    const effort = hasIndicScript(lastUserMessageText(messages)) ? "medium" : "low";

    const result = streamText({
      model,
      system,
      messages: history,
      tools: {
        plan_trains: tool({
          description:
            "Find tomorrow's Tatkal trains once origin and destination are known. from/to may be in Devanagari, Gujarati or Latin script, copied from the traveller's words.",
          inputSchema: PlanTrainsToolSchema,
        }),
      },
      stopWhen: isStepCount(1),
      maxOutputTokens: 4096,
      temperature: 0.3,
      providerOptions: reasoningOptions(effort),
      abortSignal,
    });

    for await (const part of result.fullStream) {
      if (part.type === "text-delta") {
        buffer += part.text;
        const { sentences, remainder } = splitStreamSentences(buffer);
        for (const s of sentences) {
          flushSentence(s);
        }
        buffer = remainder;
      } else if (part.type === "tool-call" && part.toolName === "plan_trains") {
        const parsed = PlanTrainsToolSchema.safeParse(part.input);
        if (parsed.success) {
          toolCall = parsed.data;
          // Flush any buffered text and stop streaming text
          flushBuffer();
          break;
        }
      } else if (part.type === "finish") {
        if (part.totalUsage) {
          usage = {
            inputTokens: part.totalUsage.inputTokens,
            outputTokens: part.totalUsage.outputTokens,
          };
        }
      } else if (part.type === "error") {
        if (textStarted) {
          writer.write({ type: "text-end", id: textId });
        }
        return { text: "", toolCall: undefined, failed: true };
      }
    }

    if (!toolCall) {
      flushBuffer();
    }

    return {
      text: emittedText,
      toolCall,
      usage,
      failed: false,
    };
  } catch {
    if (textStarted) {
      try {
        writer.write({ type: "text-end", id: textId });
      } catch {
        // stream might already be closed
      }
    }
    return { text: "", toolCall: undefined, failed: true };
  }
}
