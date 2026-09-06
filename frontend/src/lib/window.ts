import type { TatkalWindowResponse } from "@/lib/contract";

/**
 * Shared Tatkal-window + countdown helpers. Extracted from ReadyRoom.tsx and
 * BookingForm.tsx, which each carried their own copy. Pure functions only —
 * safe to import from server or client code.
 */

const IST = "Asia/Kolkata";

/**
 * Fixed demo "now": 10:00 IST on 2026-08-28 — the moment the seeded plan's
 * Tatkal window opens. When no ?now is supplied the whole app sits here, so the
 * clock reads 10:00 and the window is open. Always returned as `frozenNow` so the
 * clock stays pinned (deterministic demo); pass an explicit ?now to move it.
 */
export const DEMO_NOW_ISO = "2026-08-28T10:00:00+05:30";

export function resolveInitialEpoch(nowParam?: string | null): { initialEpoch: number; frozenNow: string } {
  const raw = (nowParam && nowParam.trim()) ? nowParam.trim() : DEMO_NOW_ISO;
  const parsed = Date.parse(raw);
  return { initialEpoch: Number.isNaN(parsed) ? Date.parse(DEMO_NOW_ISO) : parsed, frozenNow: raw };
}

export function formatClock(epoch: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: IST,
  }).format(new Date(epoch));
}

export function formatClockMs(epoch: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
    hour12: false,
    timeZone: IST,
  }).format(new Date(epoch));
}

export function formatStampIST(epoch: number): string {
  return `${new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: IST,
  }).format(new Date(epoch))} IST`;
}

/** Naive fallback race time: today at 10:00 local. Prefer a real window's opensAt. */
export function raceEpochOf(epoch: number): number {
  const race = new Date(epoch);
  race.setHours(10, 0, 0, 0);
  return race.getTime();
}

export function secondsUntil(targetEpoch: number, epoch: number): number {
  return Math.max(0, Math.floor((targetEpoch - epoch) / 1000));
}

export interface CountdownParts {
  days: number;
  hours: string; // zero-padded
  minutes: string; // zero-padded
  seconds: string; // zero-padded
}

/** Split a second-count into zero-padded parts — feeds the digit-roll animation. */
export function countdownParts(value: number): CountdownParts {
  return {
    days: Math.floor(value / 86_400),
    hours: Math.floor((value % 86_400) / 3_600).toString().padStart(2, "0"),
    minutes: Math.floor((value % 3_600) / 60).toString().padStart(2, "0"),
    seconds: (value % 60).toString().padStart(2, "0"),
  };
}

/** "Nd HHh" when a day or more out, else "HH:MM:SS". */
export function countdown(value: number): string {
  const { days, hours, minutes, seconds } = countdownParts(value);
  if (days > 0) return `${days}d ${hours}h`;
  return `${hours}:${minutes}:${seconds}`;
}

/** "HH:MM:SS" always (no day collapse) — the big race clock. */
export function countdownClock(value: number): string {
  const { days, hours, minutes, seconds } = countdownParts(value);
  const h = (days * 24 + Number(hours)).toString().padStart(2, "0");
  return `${h}:${minutes}:${seconds}`;
}

/**
 * Client-side derivation of the Tatkal window when the backend `/api/window`
 * is unavailable or the clock is frozen under `?now=` (the backend ignores
 * `?now`). Rule: opens 10:00 IST the day before the journey date; closes at
 * 23:59:59 on the journey date.
 */
export function deriveWindow(trainId: string, classCode: string, date: string, now: number): TatkalWindowResponse | null {
  if (!date) return null;
  const journeyDate = new Date(`${date}T00:00:00+05:30`);
  const opensAt = new Date(journeyDate);
  opensAt.setDate(opensAt.getDate() - 1);
  opensAt.setHours(10, 0, 0, 0);
  const closesAt = new Date(journeyDate);
  closesAt.setHours(23, 59, 59, 0);
  const state = now < opensAt.getTime() ? "upcoming" : now >= closesAt.getTime() ? "closed" : "open";
  return {
    trainId,
    classCode,
    date,
    bookingDate: opensAt.toISOString().slice(0, 10),
    opensAt: opensAt.getTime(),
    closesAt: closesAt.getTime(),
    state,
    source: "timetable-rule",
    rule: "Tatkal opens at 10:00 IST one calendar day before departure from the boarding origin.",
  };
}

/** "Mon, 28 Aug 10:00" — IST label for a window's opensAt. */
export function formatOpensAt(window: TatkalWindowResponse | null): string {
  if (!window) return "Tatkal window timing is loading";
  return new Date(window.opensAt).toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: IST,
  });
}

/** One-line human status for a window. */
export function describeWindow(window: TatkalWindowResponse | null): string {
  if (!window) return "Tatkal timing is loading";
  if (window.state === "open") return "Tatkal is open now";
  if (window.state === "closed") return "Tatkal is closed";
  return `Opens ${formatOpensAt(window)} IST`;
}
