// Rule-based turn classifier (no model call). Used by pipeline.ts to decide whether a
// turn's slot extraction can be skipped (a pure "confirm" reply carries no new slots)
// and, longer term, to steer tool/reasoning-effort choices (build notes §3 step 3).
import type { SessionRecord } from "./session-store";

export type TurnType = "greeting" | "confirm" | "correction" | "new-search" | "question";

const GREETING_WORDS = [
  "hi",
  "hello",
  "hey",
  "namaste",
  "namaskar",
  "नमस्ते",
  "नमस्कार",
  "हाय",
  "નમસ્તે",
  "કેમ છો",
  "kem cho",
] as const;

// EN/HI/GU confirm words (PRD §8.3: "yes, haan, ok, search, खोजें, હા ... on a message
// following a read-back"). classifyTurn does not know whether a read-back was actually
// shown — pipeline.ts only treats this as a confirm turn when it matters.
const CONFIRM_WORDS = [
  "yes",
  "yeah",
  "yep",
  "yup",
  "ok",
  "okay",
  "confirm",
  "search",
  "sure",
  "go ahead",
  "haan",
  "han",
  "हाँ",
  "हां",
  "जी हाँ",
  "ठीक",
  "ठीक है",
  "खोजें",
  "હા",
  "હં",
  "બરાબર",
  "શોધો",
] as const;

const CORRECTION_WORDS = [
  "change",
  "actually",
  "no wait",
  "not that",
  "different",
  "wrong",
  "badlo",
  "badal do",
  "बदलो",
  "बदल दो",
  "बदलिए",
  "नहीं",
  "गलत",
  "બદલો",
  "ના",
  "ખોટું",
] as const;

const QUESTION_WORDS = [
  "what",
  "why",
  "how",
  "when",
  "which",
  "kya",
  "kyu",
  "kyun",
  "kaise",
  "kab",
  "क्या",
  "क्यों",
  "कैसे",
  "कब",
  "kem",
  "kevi",
  "kyare",
  "કેમ",
  "કેવી",
  "ક્યારે",
  "શું",
] as const;

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Word/phrase match with Unicode boundaries (EN/HI/GU), mirroring dates.ts's matcher. */
function matchesToken(text: string, token: string): boolean {
  const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegex(token)}(?=[^\\p{L}\\p{N}]|$)`, "iu");
  return pattern.test(text);
}

function matchesAny(text: string, words: readonly string[]): boolean {
  return words.some((word) => matchesToken(text, word));
}

/**
 * Classifies a turn by simple word/pattern rules, no model call. `previous` is accepted
 * per the contract (future rules may use the last assistant turn for context) but the
 * current ruleset only inspects `text`.
 */
export function classifyTurn(text: string, _previous: SessionRecord | null): TurnType {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return "question";

  const wordCount = trimmed.split(/\s+/).length;

  if (wordCount <= 4 && matchesAny(trimmed, GREETING_WORDS)) {
    return "greeting";
  }
  if (matchesAny(trimmed, CONFIRM_WORDS)) {
    return "confirm";
  }
  if (matchesAny(trimmed, CORRECTION_WORDS)) {
    return "correction";
  }
  if (trimmed.endsWith("?") || matchesAny(trimmed, QUESTION_WORDS)) {
    return "question";
  }
  return "new-search";
}
