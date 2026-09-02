import type { Language } from "./schemas";
import { findFestival } from "./festivals-2026";

const IST_TIMEZONE = "Asia/Kolkata";

export interface ResolvedDate {
  text: string;
  iso?: string;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

interface WeekdayPattern {
  dow: number; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  words: string[];
}

const WEEKDAYS_CONFIG: WeekdayPattern[] = [
  { dow: 0, words: ["sunday", "sun", "ravivar", "रविवार", "itvar", "इतवार", "રવિવાર"] },
  { dow: 1, words: ["monday", "mon", "somvar", "somvaar", "सोमवार", "સોમવાર"] },
  { dow: 2, words: ["tuesday", "tue", "mangalvar", "mangalvaar", "मंगलवार", "મંગળવાર"] },
  { dow: 3, words: ["wednesday", "wed", "budhvar", "budhvaar", "बुधवार", "બુધવાર"] },
  {
    dow: 4,
    words: [
      "thursday",
      "thu",
      "guruvar",
      "guruvaar",
      "गुरुवार",
      "veervar",
      "वीरवार",
      "brihaspativar",
      "बृहस्पतिवार",
      "ગુરુવાર",
    ],
  },
  { dow: 5, words: ["friday", "fri", "shukravar", "shukravaar", "शुक्रवार", "શુક્રવાર"] },
  { dow: 6, words: ["saturday", "sat", "shanivar", "shanivaar", "शनिवार", "શનિવાર"] },
];

function getIstDateParts(epoch: number): { y: number; m: number; d: number; dow: number } {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  });
  const parts = formatter.formatToParts(new Date(epoch));
  let y = 0;
  let m = 0;
  let d = 0;
  let weekdayStr = "";

  for (const p of parts) {
    if (p.type === "year") y = parseInt(p.value, 10);
    if (p.type === "month") m = parseInt(p.value, 10);
    if (p.type === "day") d = parseInt(p.value, 10);
    if (p.type === "weekday") weekdayStr = p.value;
  }

  const dowMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dow = dowMap[weekdayStr] ?? new Date(Date.UTC(y, m - 1, d)).getUTCDay();

  return { y, m, d, dow };
}

function formatIso(y: number, m: number, d: number, offsetDays = 0): string {
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const nd = String(dt.getUTCDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}

/**
 * Escapes regex special characters in a string.
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Matches a word or phrase with Unicode boundaries (supports English, Hindi, Gujarati).
 */
function matchUnicodeToken(text: string, token: string): string | null {
  const pattern = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])(${escapeRegex(token)})(?=[^\\p{L}\\p{N}]|$)`,
    "iu",
  );
  const match = text.match(pattern);
  return match ? match[1] : null;
}

/**
 * Resolves any mentioned date from user input (EN, HI, GU, festivals, relative dates).
 * Returns { text, iso } or null if no date is mentioned.
 * It never changes the searched date; the caller compares iso with journeyDate().
 */
export function resolveMentionedDate(
  text: string,
  nowEpoch: number,
  _language?: Language,
): ResolvedDate | null {
  if (!text || typeof text !== "string") return null;

  const lower = text.trim().toLowerCase();
  const { y, m, d, dow } = getIstDateParts(nowEpoch);

  // 1. Check Festival names
  const fest = findFestival(text);
  if (fest) {
    let matchedSnippet: string = fest.id;
    for (const alias of fest.aliases) {
      if (lower.includes(alias.toLowerCase())) {
        matchedSnippet = alias;
        break;
      }
    }
    return {
      text: matchedSnippet,
      iso: fest.date,
    };
  }

  // 2. Relative day expressions: +3 days (narso, tarso)
  const plusThreeTokens = ["narso", "narson", "नरसों", "tarso", "tarson", "तरसों"];
  for (const token of plusThreeTokens) {
    const matched = matchUnicodeToken(text, token);
    if (matched) {
      return {
        text: matched,
        iso: formatIso(y, m, d, 3),
      };
    }
  }

  // 3. Relative day expressions: +2 days (day after tomorrow, day after, parso, parme)
  const plusTwoTokens = [
    "day after tomorrow",
    "day after",
    "parso",
    "parson",
    "परसों",
    "parme",
    "પરમે",
    "paravadi",
    "પરવાદી",
  ];
  for (const token of plusTwoTokens) {
    const matched = matchUnicodeToken(text, token);
    if (matched) {
      return {
        text: matched,
        iso: formatIso(y, m, d, 2),
      };
    }
  }

  // 4. Relative day expressions: +1 day (tomorrow, kal, kale)
  const tomorrowTokens = ["tomorrow", "kal", "कल", "kale", "કાલે"];
  for (const token of tomorrowTokens) {
    const matched = matchUnicodeToken(text, token);
    if (matched) {
      return {
        text: matched,
        iso: formatIso(y, m, d, 1),
      };
    }
  }

  // 5. Relative day expressions: today (today, aaj, aaje)
  const todayTokens = ["today", "aaj", "आज", "aaje", "આજે"];
  for (const token of todayTokens) {
    const matched = matchUnicodeToken(text, token);
    if (matched) {
      return {
        text: matched,
        iso: formatIso(y, m, d, 0),
      };
    }
  }

  // 6. Modified weekdays:
  // "next Monday", "agle somvar", "aavta somvar", "अगले सोमवार", "આવતા સોમવાર"
  const nextPrefixes = ["next", "agle", "अगले", "aavta", "આવતા"];
  // "this Friday", "is shukravar", "aa shukravaar", "इस शुक्रवार", "આ શુક્રવાર"
  const thisPrefixes = ["this", "is", "इस", "aa", "આ"];

  for (const { dow: targetDow, words } of WEEKDAYS_CONFIG) {
    for (const word of words) {
      // Check for next <weekday>
      for (const prefix of nextPrefixes) {
        const phrase = `${prefix} ${word}`;
        const matched = matchUnicodeToken(text, phrase);
        if (matched) {
          let diff = (targetDow - dow + 7) % 7;
          if (diff === 0) diff = 7;
          return {
            text: matched,
            iso: formatIso(y, m, d, diff),
          };
        }
      }

      // Check for this <weekday>
      for (const prefix of thisPrefixes) {
        const phrase = `${prefix} ${word}`;
        const matched = matchUnicodeToken(text, phrase);
        if (matched) {
          const diff = (targetDow - dow + 7) % 7;
          return {
            text: matched,
            iso: formatIso(y, m, d, diff),
          };
        }
      }

      // Check for bare weekday
      const matchedBare = matchUnicodeToken(text, word);
      if (matchedBare) {
        let diff = (targetDow - dow + 7) % 7;
        if (diff === 0) diff = 7;
        return {
          text: matchedBare,
          iso: formatIso(y, m, d, diff),
        };
      }
    }
  }

  // 7. Explicit day + month formats: e.g. "5 Sep", "5th September", "25 October"
  const dayMonthRegex =
    /(?:^|[^\p{L}\p{N}])(\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?))(?=[^\p{L}\p{N}]|$)/iu;
  const dayMonthMatch = text.match(dayMonthRegex);
  if (dayMonthMatch) {
    const matchedSnippet = dayMonthMatch[1];
    const parts = matchedSnippet.split(/\s+/);
    const dayNum = parseInt(parts[0], 10);
    const monthKey = parts[1].toLowerCase();
    const monthNum = MONTH_MAP[monthKey];
    if (monthNum && dayNum >= 1 && dayNum <= 31) {
      const padM = String(monthNum).padStart(2, "0");
      const padD = String(dayNum).padStart(2, "0");
      return {
        text: matchedSnippet,
        iso: `${y}-${padM}-${padD}`,
      };
    }
  }

  // 8. Month + day formats: e.g. "September 5", "Sep 5th"
  const monthDayRegex =
    /(?:^|[^\p{L}\p{N}])((?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?)(?=[^\p{L}\p{N}]|$)/iu;
  const monthDayMatch = text.match(monthDayRegex);
  if (monthDayMatch) {
    const matchedSnippet = monthDayMatch[1];
    const parts = matchedSnippet.split(/\s+/);
    const monthKey = parts[0].toLowerCase();
    const dayNum = parseInt(parts[1], 10);
    const monthNum = MONTH_MAP[monthKey];
    if (monthNum && dayNum >= 1 && dayNum <= 31) {
      const padM = String(monthNum).padStart(2, "0");
      const padD = String(dayNum).padStart(2, "0");
      return {
        text: matchedSnippet,
        iso: `${y}-${padM}-${padD}`,
      };
    }
  }

  return null;
}
