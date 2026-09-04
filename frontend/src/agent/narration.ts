// Narration (PRD §11 fallback, deliverable 3): one tool-less model call that
// turns a code-ranked PlanProposal into two spoken-style sentences. The model
// never sees raw tool JSON or gets a chance to invent a fact — it is handed a
// compact digest (names, times, fares, odds, warnings) built from the exact
// data rank-plan.ts scored, and its output is sanitised before it ever
// reaches the UI. A turn never ends without a text part: on any failure,
// timeout, or degenerate output, a templated i18n fallback is written instead.
import { streamText, type LanguageModel, type UIMessageStreamWriter } from "ai";
import { t } from "@/i18n";
import { reasoningOptions } from "./model";
import { journeyDate } from "./journey-date";
import { writeTextPart } from "./mock-stream";
import type {
  ConfirmationRecord,
  Language,
  PlanProposal,
  ReliabilityRecord,
  TrainResult,
} from "./schemas";
import type { PlannerUIMessage } from "./stream-parts";

export interface NarrateProposalInput {
  model: LanguageModel;
  proposal: PlanProposal;
  /** The same top-≤5 trains rank-plan.ts scored, for names/times/fares. */
  trains: TrainResult[];
  /** Keyed by trainNumber. */
  reliability: Map<string, ReliabilityRecord>;
  /** Keyed by `${trainNumber}:${classCode}`. */
  confirmations: Map<string, ConfirmationRecord>;
  language: Language;
  now: number;
}

export interface NarrationResult {
  usedModel: boolean;
  usage?: { inputTokens?: number; outputTokens?: number };
}

const LANGUAGE_LABEL: Record<Language, string> = {
  en: "English",
  hi: "Hindi, Devanagari script",
  gu: "Gujarati, Gujarati script",
};

const NARRATION_TIMEOUT_MS = 12_000;
const NARRATION_MAX_OUTPUT_TOKENS = 1024;

const TAG_RE = /<[^>]*>/g;
const PLACEHOLDER_RE = /\{[^{}]*\}/g;
const FIVE_DIGIT_RE = /\b\d{5}\b/g;
const DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/g;

/** Splits on EN/HI/GU sentence-ending punctuation, keeping the punctuation. */
function splitSentences(text: string): string[] {
  const matches = text.match(/[^.!?।]+[.!?।]*/g);
  return matches ? matches.map((s) => s.trim()).filter(Boolean) : [];
}

/**
 * Strips `<...>` tags and `{placeholder}` fragments everywhere, then drops
 * any whole sentence that names a 5-digit number outside `allowedTrainNumbers`
 * or a date other than `allowedDate` — the two checks that need full-sentence
 * context rather than a simple global replace.
 */
export function sanitizeNarration(
  rawText: string,
  allowedTrainNumbers: ReadonlySet<string>,
  allowedDate: string,
): string {
  const stripped = rawText.replace(TAG_RE, "").replace(PLACEHOLDER_RE, "");
  const kept = splitSentences(stripped).filter((sentence) => {
    const numbers = sentence.match(FIVE_DIGIT_RE) ?? [];
    if (numbers.some((n) => !allowedTrainNumbers.has(n))) return false;
    const dates = sentence.match(DATE_RE) ?? [];
    if (dates.some((d) => d !== allowedDate)) return false;
    return true;
  });
  return kept.join(" ").replace(/\s+/g, " ").trim();
}

interface DigestCandidate {
  role: "primary" | "backup";
  trainNumber: string;
  name: string;
  classCode: string;
  departure: string;
  arrival: string;
  fare: number;
  onTimePct: number | null;
  confirmProbability: number | null;
  warnings: string[];
}

function buildDigest(
  proposal: PlanProposal,
  trains: TrainResult[],
  reliability: Map<string, ReliabilityRecord>,
  confirmations: Map<string, ConfirmationRecord>,
): { journeyDate: string; candidates: DigestCandidate[] } {
  const byNumber = new Map(trains.map((train) => [train.trainNumber, train]));

  const candidates: DigestCandidate[] = proposal.candidates.map((candidate) => {
    const train = byNumber.get(candidate.trainNumber);
    const cls = train?.classes.find((c) => c.code === candidate.classCode);
    const rel = reliability.get(candidate.trainNumber);
    const conf = confirmations.get(`${candidate.trainNumber}:${candidate.classCode}`);
    const confirmChanceFallback = cls?.availability.confirmChance;

    return {
      role: candidate.role,
      trainNumber: candidate.trainNumber,
      name: train?.name ?? "",
      classCode: candidate.classCode,
      departure: train?.departure ?? "",
      arrival: train?.arrival ?? "",
      fare: cls?.fare ?? 0,
      onTimePct: rel?.onTimePct30d ?? train?.reliability?.onTimePct ?? null,
      confirmProbability: conf?.probability ?? (confirmChanceFallback != null ? confirmChanceFallback / 100 : null),
      warnings: candidate.warnings,
    };
  });

  return { journeyDate: proposal.slots.date.iso, candidates };
}

function buildTemplatedSummary(proposal: PlanProposal, trains: TrainResult[], language: Language): string {
  if (proposal.status !== "found" || proposal.candidates.length === 0) {
    return t(language, "summary.notFound");
  }
  const primary = proposal.candidates.find((c) => c.role === "primary") ?? proposal.candidates[0];
  const train = trains.find((tr) => tr.trainNumber === primary.trainNumber);
  return t(language, "summary.found", {
    count: proposal.candidates.length,
    primary: train?.name ?? primary.trainNumber,
    number: primary.trainNumber,
  });
}

const NARRATION_SYSTEM_PROMPT = [
  "You write a short spoken-style summary of an Indian Railways Tatkal travel plan for the traveller.",
  "You will be given a JSON digest of the trains already chosen by the planning code — never call a tool, never invent a train, time, fare, or number.",
  "Mention only the trains present in the JSON digest. Do not mention any other train.",
  "Write in the traveller's language and script exactly as instructed in the prompt.",
  "Numbers, train numbers, class codes, times and dates must stay in Latin digits.",
  "Exactly two sentences. Sentence case. No lists, no markup, no curly-brace placeholders.",
].join(" ");

/**
 * Runs the tool-less narration model call and writes exactly one text part
 * (`textId`) to `writer` — the sanitised model output, or a templated i18n
 * fallback when the model fails, times out, or yields nothing usable.
 */
export async function narrateProposal(
  input: NarrateProposalInput,
  writer: UIMessageStreamWriter<PlannerUIMessage>,
  textId: string,
): Promise<NarrationResult> {
  const { model, proposal, trains, reliability, confirmations, language, now } = input;
  const journeyIso = journeyDate(now);

  const fallback = (): NarrationResult => {
    writeTextPart(writer, textId, buildTemplatedSummary(proposal, trains, language));
    return { usedModel: false };
  };

  // Nothing to narrate honestly — the not_found card + suggestions already say
  // everything; skip the model call entirely rather than risk it inventing a train.
  if (proposal.status !== "found" || proposal.candidates.length === 0) {
    return fallback();
  }

  const digest = buildDigest(proposal, trains, reliability, confirmations);
  const allowedTrainNumbers = new Set(proposal.candidates.map((c) => c.trainNumber));

  const prompt = `${JSON.stringify(digest)}\nWrite two sentences in ${LANGUAGE_LABEL[language]} for the traveller; mention only these trains.`;

  try {
    const result = streamText({
      model,
      system: NARRATION_SYSTEM_PROMPT,
      prompt,
      maxOutputTokens: NARRATION_MAX_OUTPUT_TOKENS,
      providerOptions: reasoningOptions("low"),
      abortSignal: AbortSignal.timeout(NARRATION_TIMEOUT_MS),
    });

    // Buffered rather than flushed delta-by-delta: the sentence-level checks
    // below (5-digit numbers, dates) need full-sentence context, so nothing is
    // written to `writer` until the complete, sanitised text is known — this
    // is what keeps a rejected sentence from ever reaching the client instead
    // of needing to be retracted after the fact.
    const rawText = await result.text;
    const usage = await result.usage;

    const sanitized = sanitizeNarration(rawText, allowedTrainNumbers, journeyIso);
    if (!sanitized) {
      return fallback();
    }

    writeTextPart(writer, textId, sanitized);
    return { usedModel: true, usage: { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens } };
  } catch {
    return fallback();
  }
}
