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
  replyHint?: "latin-hindi" | "default";
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  apiKey?: string;
  maxTokens?: number;
}

export interface NarrationResult {
  usedModel: boolean;
  text: string;
  usage?: { inputTokens?: number; outputTokens?: number };
}

const LANGUAGE_LABEL: Record<Language, string> = {
  en: "English",
  hi: "Hindi, Devanagari script",
  gu: "Gujarati, Gujarati script",
};

const NARRATION_TIMEOUT_MS = 25_000;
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
  replyHint?: "latin-hindi" | "default",
): string {
  if (language === "hi" && replyHint === "latin-hindi") {
    if (proposal.status !== "found" || proposal.candidates.length === 0) {
      return "Koyi train nahi mili.";
    }
    const primary = proposal.candidates.find((c) => c.role === "primary") ?? proposal.candidates[0];
    const train = trains.find((tr) => tr.trainNumber === primary.trainNumber);
    const primaryName = train?.name ?? digest.candidates.find((c) => c.trainNumber === primary.trainNumber)?.name ?? primary.trainNumber;
    let text = `Kal ke liye Tatkal vikalp: ${primaryName} (${primary.trainNumber}) sabse behtar vikalp hai.`;
    if (proposal.constraintUnmet && proposal.constraintUnmet.length > 0) {
      text += " Koyi train limit ke andar nahi mili, yeh sabse paas hain.";
    }
    return text.trim();
  }

  if (proposal.status !== "found" || proposal.candidates.length === 0) {
    return t(language, "summary.notFound");
  }
  const primary = proposal.candidates.find((c) => c.role === "primary") ?? proposal.candidates[0];
  const train = trains.find((tr) => tr.trainNumber === primary.trainNumber);
  const primaryName = train?.name ?? digest.candidates.find((c) => c.trainNumber === primary.trainNumber)?.name ?? primary.trainNumber;

  const intro = t(language, "results.intro");
  const found = t(language, "summary.found", {
    count: proposal.candidates.length,
    primary: primaryName,
    number: primary.trainNumber,
  });

  let text = `${intro} ${found}`;
  if (proposal.constraintUnmet && proposal.constraintUnmet.length > 0) {
    text += ` ${t(language, "summary.constraintUnmet")}`;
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

  const fallback = (): NarrationResult => {
    const templated = buildTemplatedSummary(proposal, digest, trains, language, input.replyHint);
    writeTextPart(writer, textId, templated);
    return { usedModel: false, text: templated };
  };

  if (proposal.status !== "found" || proposal.candidates.length === 0) {
    return { usedModel: false, text: "" };
  }

  const allowedTrainNumbers = new Set(proposal.candidates.map((c) => c.trainNumber));

  let languageInstruction = LANGUAGE_LABEL[language];
  if (language === "hi" && input.replyHint === "latin-hindi") {
    languageInstruction = "Hindi written in Latin letters";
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
      const errText = await res.text();
      console.error("narrateProposal res not ok:", res.status, errText);
      return fallback();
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
      console.error("narrateProposal empty rawText");
      return fallback();
    }

    const sanitized = sanitizeNarration(rawText, allowedTrainNumbers, journeyIso);
    if (!sanitized) {
      console.error("narrateProposal sanitized is empty from rawText:", rawText);
      return fallback();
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
    console.error("narrateProposal catch:", err);
    return fallback();
  }
}
