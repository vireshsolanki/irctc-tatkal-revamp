// Slot extraction (PRD §8.3 step 3a; build notes §3 step 3a). One `generateText` call
// with a strict `Output.object` schema, low reasoning effort, no tools. This is the
// ONLY place the model gets to guess a station/class/date — guards.ts's applyGate then
// resolves stations against the backend and computes `missing`/`date`/`needsConfirm`
// itself, so a mis-extraction here can only ever widen `missing`, never invent a code.
import { generateText, Output, type LanguageModel } from "ai";
import { ExtractionSchema, type Extraction, type Language, type Slots } from "./schemas";
import { reasoningOptions } from "./model";
import { normalizeExtraction } from "./normalize";

export interface ExtractSlotsInput {
  model: LanguageModel;
  text: string;
  language: Language;
  previousSlots?: Slots;
}

/** All-null extraction: the safe fallback whenever the model call fails or is skipped. */
export function emptyExtraction(): Extraction {
  return {
    from: null,
    to: null,
    classCode: null,
    passengers: null,
    quota: null,
    dateText: null,
    departAfter: null,
    departBefore: null,
    avoidSpecial: null,
    language: null,
  };
}

function buildExtractionSystemPrompt(language: Language, previousSlots?: Slots): string {
  return [
    "Extract only the trip details the traveller explicitly states in their latest message below.",
    "Never guess, infer, or carry forward a value the message itself does not say — leave a field null when it is not mentioned this turn.",
    "",
    "Fields:",
    "- from: the origin station, city, or place exactly as said, or null",
    "- to: the destination station, city, or place exactly as said, or null",
    "- classCode: one of SL, 3A, 2A, 1A, CC, EC, 2S, 3E if a travel class was named, or null",
    "- passengers: the number of travellers if a count was given, or null",
    "- quota: TQ or PT if a quota was named, or null",
    "- dateText: the exact words used for a day/date, if any, or null (do not compute a date yourself)",
    "- departAfter / departBefore: HH:mm if a departure-time preference was given, or null",
    "- avoidSpecial: true only if the person explicitly asked to avoid special trains, or null",
    "- language: the language code (en, hi, or gu) that this message itself is written in",
    "",
    `The session's expected reply language is ${language}.`,
    `Trip details already on record (context only — do not copy a value into your output unless the latest message restates or changes it): ${JSON.stringify(previousSlots ?? {})}`,
  ].join("\n");
}

/**
 * Extracts trip slots from one user message. Never throws: any model or parsing
 * failure returns an all-null Extraction so the required-slot gate simply asks.
 */
export async function extractSlots(input: ExtractSlotsInput): Promise<Extraction> {
  const { model, text, language, previousSlots } = input;
  const empty = emptyExtraction();

  if (!text || !text.trim()) {
    return empty;
  }

  try {
    const result = await generateText({
      model,
      system: buildExtractionSystemPrompt(language, previousSlots),
      prompt: text,
      output: Output.object({ schema: ExtractionSchema }),
      // MODEL_LIMITS.extraction.maxOutputTokens (1,024) is too tight against a
      // real Sarvam call: reasoning tokens (even at "low" effort) can consume
      // the whole budget before the structured JSON completes, which surfaces
      // as AI_NoOutputGeneratedError and silently degrades every extraction to
      // all-null (P1c live check, 2026-09-04, session ...4/5 against the real
      // key: "Ahmedabad se Mumbai kal, sleeper, 2 log" extracted nothing at
      // 1,024 tokens; extracted from/classCode/passengers correctly at 3,000).
      // Kept local to this call rather than raised in model.ts, which is
      // outside this package's scope this round — see the P1c report.
      maxOutputTokens: 3000,
      providerOptions: reasoningOptions("low"),
    });

    const parsed = ExtractionSchema.safeParse(result.output);
    const base = parsed.success ? parsed.data : empty;
    return normalizeExtraction(base, text);
  } catch {
    return normalizeExtraction(empty, text);
  }
}
