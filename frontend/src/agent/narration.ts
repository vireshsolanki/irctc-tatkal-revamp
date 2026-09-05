import type { LanguageModel, UIMessageStreamWriter } from "ai";
import { t } from "@/i18n";
import { journeyDate } from "./journey-date";
import { writeTextPart } from "./mock-stream";
import type {
  ConfirmationRecord,
  Language,
  PlanProposal,
  ReliabilityRecord,
  ResultDigest,
  TrainResult,
} from "./schemas";
import type { PlannerUIMessage } from "./stream-parts";

export interface NarrateProposalInput {
  model?: LanguageModel;
  proposal: PlanProposal;
  digest?: ResultDigest;
  trains?: TrainResult[];
  reliability?: Map<string, ReliabilityRecord>;
  confirmations?: Map<string, ConfirmationRecord>;
  language: Language;
  now: number;
  replyHint?: "latin-hindi" | "latin-gujarati" | "default";
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  apiKey?: string;
  maxTokens?: number;
}

export type NarrationFallbackReason =
  | `http_${number}`
  | "timeout"
  | "empty"
  | "sanitised_empty"
  | "error";

export interface NarrationResult {
  usedModel: boolean;
  text: string;
  usage?: { inputTokens?: number; outputTokens?: number };
  reason?: NarrationFallbackReason;
}

const LANGUAGE_LABEL: Record<Language, string> = {
  en: "English",
  hi: "Hindi, Devanagari script",
  gu: "Gujarati, Gujarati script",
};

const NARRATION_TIMEOUT_MS = 20_000;
const NARRATION_MAX_OUTPUT_TOKENS = 4096;

const TAG_RE = /<[^>]*>/g;
const PLACEHOLDER_RE = /\{[^{}]*\}/g;
const FIVE_DIGIT_RE = /\b\d{5}\b/g;
const DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/g;

/** Splits on EN/HI/GU sentence-ending punctuation, keeping the punctuation. A period followed by a digit is not a terminator. */
export function splitSentences(text: string): string[] {
  const matches = text.match(/(?:(?:\.\d)|[^.!?।])+(?:(?:\.(?!\d))|[!?।])*/g);
  return matches ? matches.map((s) => s.trim()).filter(Boolean) : [];
}

/**
 * Strips <...> tags and {placeholder} fragments everywhere, then drops
 * any whole sentence that names a 5-digit number outside allowedTrainNumbers
 * or a date other than allowedDate.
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

function isTimeoutError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") return true;
    if (/timeout/i.test(err.message)) return true;
  }
  if (typeof DOMException !== "undefined" && err instanceof DOMException) {
    if (err.name === "TimeoutError" || err.name === "AbortError") return true;
  }
  return false;
}

function buildFallbackDigest(
  proposal: PlanProposal,
  trains: TrainResult[],
  reliability?: Map<string, ReliabilityRecord>,
  confirmations?: Map<string, ConfirmationRecord>,
): ResultDigest {
  const byNumber = new Map(trains.map((train) => [train.trainNumber, train]));

  const candidates = proposal.candidates.map((candidate) => {
    const train = byNumber.get(candidate.trainNumber);
    const cls = train?.classes.find((c) => c.code === candidate.classCode);
    const rel = reliability?.get(candidate.trainNumber);
    const conf = confirmations?.get(`${candidate.trainNumber}:${candidate.classCode}`);
    const confirmChanceFallback = cls?.availability.confirmChance;

    return {
      role: candidate.role,
      trainNumber: candidate.trainNumber,
      name: train?.name ?? candidate.trainNumber,
      classCode: candidate.classCode,
      departure: train?.departure ?? "",
      arrival: train?.arrival ?? "",
      durationMin: train?.durationMin ?? 0,
      fare: cls?.fare ?? 0,
      availability: cls?.availability.value ?? "",
      avgDelayMin: (() => {
        const raw = rel?.avgDelayMin ?? train?.reliability?.avgDelayMin;
        return raw != null ? Math.round(raw) : undefined;
      })(),
      onTimePct: (() => {
        const raw = rel?.onTimePct30d ?? train?.reliability?.onTimePct;
        return raw != null ? Math.round(raw) : undefined;
      })(),
      confirmProbability: conf?.probability ?? (confirmChanceFallback != null ? confirmChanceFallback / 100 : undefined),
      warnings: candidate.warnings,
    };
  });

  const candidateNumbers = new Set(proposal.candidates.map((c) => c.trainNumber));
  const others = trains
    .filter((t) => !candidateNumbers.has(t.trainNumber))
    .map((t) => {
      const raw = reliability?.get(t.trainNumber)?.avgDelayMin ?? t.reliability?.avgDelayMin;
      return {
        trainNumber: t.trainNumber,
        name: t.name,
        departure: t.departure,
        arrival: t.arrival,
        avgDelayMin: raw != null ? Math.round(raw) : undefined,
      };
    });

  return {
    journeyDate: proposal.slots.date.iso,
    from: { code: proposal.slots.from?.code ?? "", name: proposal.slots.from?.query ?? "" },
    to: { code: proposal.slots.to?.code ?? "", name: proposal.slots.to?.query ?? "" },
    constraints: proposal.slots.preferences,
    candidates,
    others,
    constraintUnmet: proposal.constraintUnmet,
  };
}

function buildTemplatedSummary(
  proposal: PlanProposal,
  digest: ResultDigest,
  trains: TrainResult[],
  language: Language,
  replyHint?: "latin-hindi" | "latin-gujarati" | "default",
): string {
  const isLatinHindi = language === "hi" && replyHint === "latin-hindi";
  const isLatinGujarati = language === "gu" && replyHint === "latin-gujarati";
  const isLatin = isLatinHindi || isLatinGujarati;

  if (proposal.status !== "found" || proposal.candidates.length === 0) {
    if (isLatinGujarati) {
      return "Aavtikal mate koi train mali nathi. Najiknu station, bijo class ke Quick mode ajmavo.";
    }
    return isLatinHindi ? "Koyi train nahi mili." : t(language, "summary.notFound");
  }

  const primaryProposal = proposal.candidates.find((c) => c.role === "primary") ?? proposal.candidates[0];
  const primaryDigest = digest.candidates.find((c) => c.role === "primary") ?? digest.candidates[0];
  const primaryNumber = primaryDigest?.trainNumber ?? primaryProposal.trainNumber;
  const train = trains.find((tr) => tr.trainNumber === primaryNumber);
  const primaryName = primaryDigest?.name ?? train?.name ?? primaryNumber;

  const backupDigest =
    digest.candidates.find((c) => c.role === "backup") ??
    (digest.candidates.length > 1 && digest.candidates[1].trainNumber !== primaryNumber ? digest.candidates[1] : undefined);
  const backupProposal =
    proposal.candidates.find((c) => c.role === "backup") ??
    (proposal.candidates.length > 1 && proposal.candidates[1].trainNumber !== primaryNumber ? proposal.candidates[1] : undefined);
  const backupNumber = backupDigest?.trainNumber ?? backupProposal?.trainNumber;
  const backupTrain = backupNumber ? trains.find((tr) => tr.trainNumber === backupNumber) : undefined;
  const backupName = backupDigest?.name ?? backupTrain?.name ?? backupNumber;

  const maxDelayMin = digest.constraints?.maxDelayMin ?? proposal.slots.preferences?.maxDelayMin;
  const hasUnmetDelay = Boolean(
    digest.constraintUnmet?.includes("maxDelayMin") ||
    proposal.constraintUnmet?.includes("maxDelayMin"),
  );

  // Case 1: when the digest has constraints.maxDelayMin
  if (maxDelayMin != null) {
    const limit = maxDelayMin;
    const minutes = primaryDigest?.avgDelayMin ?? train?.reliability?.avgDelayMin ?? 0;
    const pct = primaryDigest?.onTimePct ?? train?.reliability?.onTimePct ?? 0;

    const foundKey = isLatin ? "summary.foundDelayLatin" : "summary.foundDelay";
    const foundDelayText = t(isLatinHindi ? "hi" : (isLatinGujarati ? "gu" : language), foundKey, {
      primaryName,
      number: primaryNumber,
      minutes,
      pct,
      limit,
    });

    let backupDelayText: string | undefined;
    if (backupNumber && backupName) {
      const backupKey = isLatin ? "summary.backupDelayLatin" : "summary.backupDelay";
      const backupMinutes = backupDigest?.avgDelayMin ?? backupTrain?.reliability?.avgDelayMin ?? 0;
      backupDelayText = t(isLatinHindi ? "hi" : (isLatinGujarati ? "gu" : language), backupKey, {
        backupName,
        backupNumber,
        backupMinutes,
      });
    }

    let text = foundDelayText;
    if (backupDelayText) {
      text += ` ${backupDelayText}`;
    }

    if (hasUnmetDelay) {
      const unmetPrefix = isLatin
        ? t(isLatinHindi ? "hi" : (isLatinGujarati ? "gu" : language), "summary.constraintUnmetLatin")
        : t(language, "summary.constraintUnmet");
      text = `${unmetPrefix} ${text}`;
    }

    return text.trim();
  }

  // Case 2: without a delay constraint, keep today's fallback but append primary delay/on-time sentence when figures exist
  const hasFigures = primaryDigest?.avgDelayMin != null && primaryDigest?.onTimePct != null;

  if (isLatin) {
    let text = isLatinGujarati
      ? `Aavtikal mate Tatkal vikalp: ${primaryName} (${primaryNumber}) shreshth vikalp chhe.`
      : `Kal ke liye Tatkal vikalp: ${primaryName} (${primaryNumber}) sabse behtar vikalp hai.`;
    if (proposal.constraintUnmet && proposal.constraintUnmet.length > 0) {
      text += isLatinGujarati
        ? " Koi train limit ni andar nathi mali, aa sauthi najik chhe."
        : " Koyi train limit ke andar nahi mili, yeh sabse paas hain.";
    }
    if (hasFigures) {
      text += ` ${t(isLatinHindi ? "hi" : "gu", "summary.primaryDelayLatin", {
        primaryName,
        number: primaryNumber,
        minutes: primaryDigest.avgDelayMin!,
        pct: primaryDigest.onTimePct!,
      })}`;
    }
    return text.trim();
  }

  const intro = t(language, "results.intro");
  const found = t(language, "summary.found", {
    count: proposal.candidates.length,
    primary: primaryName,
    number: primaryNumber,
  });

  let text = `${intro} ${found}`;
  if (proposal.constraintUnmet && proposal.constraintUnmet.length > 0) {
    text += ` ${t(language, "summary.constraintUnmet")}`;
  }
  if (hasFigures) {
    text += ` ${t(language, "summary.primaryDelay", {
      primaryName,
      number: primaryNumber,
      minutes: primaryDigest.avgDelayMin!,
      pct: primaryDigest.onTimePct!,
    })}`;
  }
  return text.trim();
}

/**
 * Runs the tool-less narration model call and writes exactly one text part
 * (textId) to writer — the sanitised model output, or a templated i18n
 * fallback when the model fails, times out, or yields nothing usable.
 */
export async function narrateProposal(
  input: NarrateProposalInput,
  writer: UIMessageStreamWriter<PlannerUIMessage>,
  textId: string,
): Promise<NarrationResult> {
  const { proposal, language, now } = input;
  const trains = input.trains ?? [];
  const journeyIso = journeyDate(now);

  const digest = input.digest ?? buildFallbackDigest(proposal, trains, input.reliability, input.confirmations);
  const startMs = Date.now();

  const fallback = (reason: NarrationFallbackReason): NarrationResult => {
    const ms = Date.now() - startMs;
    console.warn("narration fallback", { reason, ms });
    const templated = buildTemplatedSummary(proposal, digest, trains, language, input.replyHint);
    writeTextPart(writer, textId, templated);
    return { usedModel: false, text: templated, reason };
  };

  if (proposal.status !== "found" || proposal.candidates.length === 0) {
    return { usedModel: false, text: "" };
  }

  const allowedTrainNumbers = new Set(proposal.candidates.map((c) => c.trainNumber));

  let languageInstruction = LANGUAGE_LABEL[language];
  if (language === "hi" && input.replyHint === "latin-hindi") {
    languageInstruction = "Hindi written in Latin letters";
  } else if (language === "gu" && input.replyHint === "latin-gujarati") {
    languageInstruction = "Gujarati written in Latin letters";
  }

  let systemPrompt = `You are Platform 10 AI. Given a JSON digest of trains already chosen by the planner, write 2–3 short sentences in ${languageInstruction}: one friendly opener like 'Here are the best Tatkal options for tomorrow', one sentence on why the top match fits (use its avg delay / on-time / availability figures from the digest; if the traveller set a delay limit, say the train is within it), optionally one on the backup. Mention only trains in the digest. Latin digits. No lists, no markup.`;

  if (digest.constraintUnmet && digest.constraintUnmet.length > 0) {
    systemPrompt += " Say plainly that no train met the limit and these are the closest.";
  }

  const prompt = `${JSON.stringify(digest)}\nWrite 2–3 sentences in ${languageInstruction} for the traveller; mention only these trains.`;

  const apiKey = input.apiKey ?? process.env.SARVAM_API_KEY ?? "";
  const fetchFn = input.fetchImpl ?? fetch;
  const timeoutMs = input.timeoutMs ?? NARRATION_TIMEOUT_MS;
  const maxTokens = input.maxTokens ?? NARRATION_MAX_OUTPUT_TOKENS;

  try {
    const res = await fetchFn("https://api.sarvam.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "sarvam-105b",
        stream: true,
        max_tokens: maxTokens,
        reasoning_effort: "low",
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      return fallback(`http_${res.status}`);
    }

    let rawText = "";
    let usage: { prompt_tokens?: number; completion_tokens?: number } | undefined;

    const contentType = res.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const data = (await res.json()) as {
        choices?: Array<{
          message?: { content?: string | null };
          finish_reason?: string;
        }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
        };
      };
      rawText = data.choices?.[0]?.message?.content ?? "";
      usage = data.usage;
    } else if (res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let contentText = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const payload = line.slice(6).trim();
            if (payload === "[DONE]") continue;
            try {
              const json = JSON.parse(payload);
              const delta = json.choices?.[0]?.delta;
              if (delta?.content) {
                contentText += delta.content;
              }
              if (json.usage) {
                usage = json.usage;
              }
            } catch {}
          }
        }
      }
      rawText = contentText;
    } else {
      const text = await res.text();
      try {
        const data = JSON.parse(text);
        rawText = data.choices?.[0]?.message?.content ?? "";
        usage = data.usage;
      } catch {
        rawText = "";
      }
    }

    if (!rawText) {
      return fallback("empty");
    }

    const sanitized = sanitizeNarration(rawText, allowedTrainNumbers, journeyIso);
    if (!sanitized) {
      return fallback("sanitised_empty");
    }

    writeTextPart(writer, textId, sanitized);
    return {
      usedModel: true,
      text: sanitized,
      usage: {
        inputTokens: usage?.prompt_tokens,
        outputTokens: usage?.completion_tokens,
      },
    };
  } catch (err) {
    const reason = isTimeoutError(err) ? "timeout" : "error";
    return fallback(reason);
  }
}
