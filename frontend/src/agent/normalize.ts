import type { ClassCode, Extraction } from "./schemas";
import { resolveMentionedDate } from "./dates";

interface ClassMatcher {
  code: ClassCode;
  pattern: RegExp;
}

// Ordered so longer phrases match before shorter substrings
const CLASS_MATCHERS: ClassMatcher[] = [
  // CC: "chair car"/"cc"/"chair"/"चेयर कार"/"ચેર કાર"
  { pattern: /(?:^|[^\p{L}\p{N}])(chair\s+car|चेयर\s*कार|ચેર\s*કાર)(?=[^\p{L}\p{N}]|$)/iu, code: "CC" },
  { pattern: /(?:^|[^\p{L}\p{N}])(chair|cc)(?=[^\p{L}\p{N}]|$)/iu, code: "CC" },

  // 3A: "3 tier ac"/"3ac"/"third ac"/"thri ac"/"ac 3"/"3a"/"थ्री एसी"/"तीसरा एसी"/"ત્રીજું એસી"/"3 tier"
  {
    pattern:
      /(?:^|[^\p{L}\p{N}])(3\s*tier\s*ac|third\s*ac|thri\s*ac|ac\s*3|3\s*tier|थ्री\s*एसी|तीसरा\s*एसी|ત્રીજું\s*એસી)(?=[^\p{L}\p{N}]|$)/iu,
    code: "3A",
  },
  { pattern: /(?:^|[^\p{L}\p{N}])(3ac|3a)(?=[^\p{L}\p{N}]|$)/iu, code: "3A" },

  // 2A: "2 tier"/"2ac"/"second ac"/"2a"/"सेकंड एसी"
  { pattern: /(?:^|[^\p{L}\p{N}])(2\s*tier|second\s*ac|सेकंड\s*एसी)(?=[^\p{L}\p{N}]|$)/iu, code: "2A" },
  { pattern: /(?:^|[^\p{L}\p{N}])(2ac|2a)(?=[^\p{L}\p{N}]|$)/iu, code: "2A" },

  // 1A: "first ac"/"1a"/"1ac"
  { pattern: /(?:^|[^\p{L}\p{N}])(first\s*ac)(?=[^\p{L}\p{N}]|$)/iu, code: "1A" },
  { pattern: /(?:^|[^\p{L}\p{N}])(1ac|1a)(?=[^\p{L}\p{N}]|$)/iu, code: "1A" },

  // SL: "sleeper"/"sl"/"slipar"/"स्लीपर"/"સ્લીપર"
  { pattern: /(?:^|[^\p{L}\p{N}])(sleeper|slipar|स्लीपर|સ્લીપર)(?=[^\p{L}\p{N}]|$)/iu, code: "SL" },
  { pattern: /(?:^|[^\p{L}\p{N}])(sl)(?=[^\p{L}\p{N}]|$)/iu, code: "SL" },

  // 2S: "second sitting"/"2s"
  { pattern: /(?:^|[^\p{L}\p{N}])(second\s*sitting)(?=[^\p{L}\p{N}]|$)/iu, code: "2S" },
  { pattern: /(?:^|[^\p{L}\p{N}])(2s)(?=[^\p{L}\p{N}]|$)/iu, code: "2S" },

  // EC: "executive"
  { pattern: /(?:^|[^\p{L}\p{N}])(executive)(?=[^\p{L}\p{N}]|$)/iu, code: "EC" },

  // 3E: "economy"/"3e"
  { pattern: /(?:^|[^\p{L}\p{N}])(economy)(?=[^\p{L}\p{N}]|$)/iu, code: "3E" },
  { pattern: /(?:^|[^\p{L}\p{N}])(3e)(?=[^\p{L}\p{N}]|$)/iu, code: "3E" },
];

const WORD_TO_NUMBER: Record<string, number> = {
  one: 1,
  ek: 1,
  "एक": 1,
  "એક": 1,
  two: 2,
  do: 2,
  "दो": 2,
  "બે": 2,
  three: 3,
  teen: 3,
  "तीन": 3,
  "ત્રણ": 3,
  four: 4,
  char: 4,
  "चार": 4,
  "ચાર": 4,
  five: 5,
  panch: 5,
  "पाँच": 5,
  "पांच": 5,
  "પાંચ": 5,
  six: 6,
  chhah: 6,
  "छह": 6,
  "છ": 6,
};

const PASSENGER_PATTERN =
  /(?:^|[^\p{L}\p{N}])(?:(\d+)|(one|two|three|four|five|six|ek|do|teen|char|panch|chhah|एक|दो|तीन|चार|पाँच|पांच|छह|એક|બે|ત્રણ|ચાર|પાંચ|છ))\s*(log|लोग|જણ|people|persons?|passengers?|seats?|tickets?|trave[ll]+ers?)(?=[^\p{L}\p{N}]|$)/iu;

const STATION_MISSPELLINGS: Record<string, string> = {
  banglore: "Bengaluru",
  ahmdabad: "Ahmedabad",
  bombay: "Mumbai",
  calcutta: "Kolkata",
};

/**
 * Strips trailing punctuation from station query strings and maps common misspellings.
 */
export function normalizeStationQuery(station: string | null | undefined): string | null {
  if (!station || typeof station !== "string") return null;
  const cleaned = station.replace(/[\s.,\/#!$%\^&\*;:{}=\-_`~()?]+$/u, "").trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  return STATION_MISSPELLINGS[lower] ?? cleaned;
}

/**
 * Extracts classCode from text using deterministic synonym patterns.
 */
export function extractClassFromText(text: string): ClassCode | null {
  for (const matcher of CLASS_MATCHERS) {
    if (matcher.pattern.test(text)) {
      return matcher.code;
    }
  }
  return null;
}

/**
 * Extracts passenger count from text (e.g., "2 log", "3 लोग", "2 જણ", "two people").
 */
export function extractPassengersFromText(text: string): number | null {
  const match = text.match(PASSENGER_PATTERN);
  if (!match) return null;
  if (match[1]) {
    const n = parseInt(match[1], 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  if (match[2]) {
    const key = match[2].toLowerCase();
    return WORD_TO_NUMBER[key] ?? null;
  }
  return null;
}

/**
 * Simple fallback station extraction from text when model extraction yielded null.
 */
function extractStationFallback(text: string): { from: string | null; to: string | null } {
  // e.g. "from New Delhi to Patna ..." or "New Delhi to Patna ..."
  const fromToMatch = text.match(
    /(?:(?:from|leaving\s+from|going\s+from)\s+)?([A-Za-z\s]+?)\s+(?:to)\s+([A-Za-z\s]+?)(?:\s+(?:next|on|in|tomorrow|kal|kale|for|at|day|\d)|$)/iu,
  );
  if (fromToMatch && fromToMatch[1] && fromToMatch[2]) {
    const f = fromToMatch[1].trim();
    const t = fromToMatch[2].trim();
    // Exclude noise phrases like "ticket", "chair car"
    if (f.length >= 3 && t.length >= 3 && !/ticket|seats|train/i.test(f) && !/ticket|seats|train/i.test(t)) {
      return { from: f, to: t };
    }
  }

  // e.g. "to Chennai ..."
  const toOnlyMatch = text.match(/(?:(?:to|going\s+to)\s+)([A-Za-z\s]+?)(?:\s+(?:next|on|in|tomorrow|kal|kale|for|at|day|\d)|$)/iu);
  const toOnly = toOnlyMatch?.[1]?.trim();

  // e.g. "from New Delhi ..."
  const fromOnlyMatch = text.match(/(?:(?:from|leaving\s+from|going\s+from)\s+)([A-Za-z\s]+?)(?:\s+(?:in|on|tomorrow|kal|kale|for|at|day|\d)|$)/iu);
  const fromOnly = fromOnlyMatch?.[1]?.trim();

  return {
    from: fromOnly && fromOnly.length >= 3 && !/ticket|seats|train/i.test(fromOnly) ? fromOnly : null,
    to: toOnly && toOnly.length >= 3 && !/ticket|seats|train/i.test(toOnly) ? toOnly : null,
  };
}

/**
 * Deterministic post-processing for slot extraction:
 * - Class synonyms from original text win over model's classCode
 * - Passenger words ("2 log", "3 लोग", "2 જણ", "two people") -> passengers
 * - Strip trailing punctuation and map common misspellings on from/to
 * - Fallback station & date extraction when model yields all-null
 */
export function normalizeExtraction(raw: Extraction, text: string): Extraction {
  const normText = text ?? "";

  // 1. Class code: text wins over model when text names a class
  const classFromText = extractClassFromText(normText);
  const classCode = classFromText ?? raw.classCode;

  // 2. Passengers: text wins if passenger words are detected
  const paxFromText = extractPassengersFromText(normText);
  const passengers = paxFromText ?? raw.passengers;

  // 3. Stations: strip trailing punctuation & map misspellings
  let from = normalizeStationQuery(raw.from);
  let to = normalizeStationQuery(raw.to);

  // Fallback station extraction if model missed both or either
  if (!from || !to) {
    const fallback = extractStationFallback(normText);
    if (!from && fallback.from) {
      from = normalizeStationQuery(fallback.from);
    }
    if (!to && fallback.to) {
      to = normalizeStationQuery(fallback.to);
    }
  }

  // 4. Date text fallback if model missed dateText
  let dateText = raw.dateText;
  if (!dateText && normText.trim()) {
    const mention = resolveMentionedDate(normText, Date.now());
    if (mention) {
      dateText = mention.text;
    }
  }

  return {
    ...raw,
    from,
    to,
    classCode,
    passengers,
    dateText,
  };
}
