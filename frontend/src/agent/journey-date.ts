import type { Language } from "./schemas";

const IST_TIMEZONE = "Asia/Kolkata";

const WEEKDAYS = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  hi: ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"],
  gu: ["રવિ", "સોમ", "મંગળ", "બુધ", "ગુરુ", "શુક્ર", "શનિ"],
} as const;

const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  hi: ["जन", "फ़र", "मार्च", "अप्रैल", "मई", "जून", "जुल", "अग", "सित", "अक्तू", "नव", "दिस"],
  gu: ["જાન્યુ", "ફેબ્રુ", "માર્ચ", "એપ્રિલ", "મે", "જૂન", "જુલાઈ", "ઓગસ્ટ", "સપ્ટે", "ઓક્ટો", "નવે", "ડિસે"],
} as const;

const PREFIXES = {
  en: "Tomorrow",
  hi: "कल",
  gu: "કાલે",
} as const;

/**
 * Returns YYYY-MM-DD of the calendar day after `now` in Asia/Kolkata.
 * Uses Intl with timeZone to correctly anchor the calendar day across midnight boundaries.
 */
export function journeyDate(nowEpoch: number): string {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const parts = formatter.formatToParts(new Date(nowEpoch));
  let y = 0;
  let m = 0;
  let d = 0;

  for (const part of parts) {
    if (part.type === "year") y = parseInt(part.value, 10);
    if (part.type === "month") m = parseInt(part.value, 10);
    if (part.type === "day") d = parseInt(part.value, 10);
  }

  // Next calendar day in IST
  const nextDate = new Date(Date.UTC(y, m - 1, d + 1));
  const nextY = nextDate.getUTCFullYear();
  const nextM = String(nextDate.getUTCMonth() + 1).padStart(2, "0");
  const nextD = String(nextDate.getUTCDate()).padStart(2, "0");
  return `${nextY}-${nextM}-${nextD}`;
}

/**
 * Formats an ISO date (YYYY-MM-DD) into a localized tomorrow label.
 * E.g., "Tomorrow · Thu 4 Sep", "कल · गुरु 4 सित", "કાલે · ગુરુ 4 સપ્ટે".
 */
export function journeyLabel(iso: string, language: Language = "en"): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dayOfWeek = dateObj.getUTCDay();
  const monthIdx = m - 1;

  const prefix = PREFIXES[language] ?? PREFIXES.en;
  const weekday = WEEKDAYS[language]?.[dayOfWeek] ?? WEEKDAYS.en[dayOfWeek];
  const month = MONTHS[language]?.[monthIdx] ?? MONTHS.en[monthIdx];

  return `${prefix} · ${weekday} ${d} ${month}`;
}

/**
 * Checks if the given ISO date matches tomorrow's journey date from the given epoch.
 */
export function isJourneyDate(iso: string, nowEpoch: number): boolean {
  return journeyDate(nowEpoch) === iso;
}
