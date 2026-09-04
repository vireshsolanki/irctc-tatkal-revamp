// Code-driven ranking (PRD §11 fallback, build notes §3/§4): once search_trains,
// get_train_reliability and get_confirmation_probability results are in hand,
// this module — not the model — scores each train/class pair and builds the
// PlanProposal candidates. pipeline.ts passes the result through
// tools.propose_plan.execute (grounding.ts's validateProposal), so every
// resultId cited here must be one already recorded in ctx.results: the train's
// own `r-<trainNumber>` (search_trains) or its `rel-<trainNumber>`
// (get_train_reliability) — both are always present for every scored
// candidate, since pipeline.ts only reaches rankPlan with trains it just
// fetched reliability for.
import { t } from "@/i18n";
import { journeyDate } from "./journey-date";
import {
  DISCLAIMER,
  type Candidate,
  type ClassCode,
  type ConfirmationRecord,
  type Language,
  type PlanProposal,
  type Preferences,
  type ReliabilityRecord,
  type Slots,
  type TrainResult,
  type Warning,
} from "./schemas";

export interface RankPlanInput {
  trains: TrainResult[];
  /** Keyed by trainNumber. */
  reliability: Map<string, ReliabilityRecord>;
  /** Keyed by `${trainNumber}:${classCode}`. */
  confirmations: Map<string, ConfirmationRecord>;
  slots: Slots;
  language: Language;
  now: number;
}

interface ScoredCandidate {
  train: TrainResult;
  classCode: ClassCode;
  fare: number;
  availabilityValue: string;
  confirmChanceFallback: number | null;
  onTimePctFallback: number;
  isSpecial: boolean;
  oversubscribed: boolean;
  reliability?: ReliabilityRecord;
  confirmation?: ConfirmationRecord;
  score: number;
}

const LATE_NIGHT_START_MIN = 23 * 60 + 30; // 23:30
const EARLY_MORNING_END_MIN = 4 * 60 + 30; // 04:30
const DAY_TRAIN_MAX_DURATION_MIN = 12 * 60;

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((part) => Number(part));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/** PRD §5.2's "late arrival" warning band: arrives after 23:30 or before 04:30. */
function isLateArrival(arrival: string): boolean {
  const mins = toMinutes(arrival);
  return mins >= LATE_NIGHT_START_MIN || mins < EARLY_MORNING_END_MIN;
}

function isDayTrain(train: TrainResult): boolean {
  return train.durationMin <= DAY_TRAIN_MAX_DURATION_MIN && !isLateArrival(train.arrival);
}

/**
 * 1 = departure matches every stated preference, 0.6 = no preference stated
 * (neutral, not a penalty), down to 0 = misses every stated bound.
 */
function departureFit(departure: string, prefs: Preferences | undefined): number {
  if (!prefs?.departAfter && !prefs?.departBefore) return 0.6;
  const mins = toMinutes(departure);
  let fit = 1;
  if (prefs.departAfter && mins < toMinutes(prefs.departAfter)) fit -= 0.5;
  if (prefs.departBefore && mins > toMinutes(prefs.departBefore)) fit -= 0.5;
  return Math.max(0, fit);
}

function confirmProbabilityOf(c: Pick<ScoredCandidate, "confirmation" | "confirmChanceFallback">): number {
  if (c.confirmation) return c.confirmation.probability;
  if (c.confirmChanceFallback != null) return c.confirmChanceFallback / 100;
  return 0.5;
}

function onTimePctOf(c: Pick<ScoredCandidate, "reliability" | "onTimePctFallback">): number {
  return c.reliability?.onTimePct30d ?? c.onTimePctFallback;
}

function avgDelayMinOf(c: Pick<ScoredCandidate, "reliability" | "train">): number | undefined {
  return c.reliability?.avgDelayMin ?? c.train.reliability?.avgDelayMin;
}

/**
 * Score weights per the build spec: confirmation probability 50, on-time 20,
 * departure fit 10, special −25, oversubscribed −20, late/early arrival −10.
 */
function scoreCandidate(c: ScoredCandidate, prefs: Preferences | undefined): number {
  let score = confirmProbabilityOf(c) * 50 + (onTimePctOf(c) / 100) * 20 + departureFit(c.train.departure, prefs) * 10;
  if (c.isSpecial) score -= 25;
  if (c.oversubscribed) score -= 20;
  if (isLateArrival(c.train.arrival)) score -= 10;
  return score;
}

function byScoreDesc(a: ScoredCandidate, b: ScoredCandidate): number {
  return b.score - a.score;
}

function notFoundProposal(slots: Slots, language: Language): PlanProposal {
  return {
    status: "not_found",
    slots,
    candidates: [],
    suggestions: [
      t(language, "summary.suggestNearby"),
      t(language, "summary.suggestClass"),
      t(language, "summary.suggestQuick"),
    ],
    disclaimer: DISCLAIMER,
  };
}

function buildReasons(
  c: ScoredCandidate,
  language: Language,
  earliestArrival: ScoredCandidate | undefined,
  cheapest: ScoredCandidate | undefined,
): Candidate["reasons"] {
  const reasons: Candidate["reasons"] = [];
  const trainResultId = c.train.resultId;

  if (c.reliability) {
    reasons.push({
      text: t(language, "reason.onTime", { pct: Math.round(onTimePctOf(c)) }),
      resultId: c.reliability.resultId,
    });
  }
  if (reasons.length < 3 && c === earliestArrival) {
    reasons.push({ text: t(language, "reason.earliestArrival", { time: c.train.arrival }), resultId: trainResultId });
  }
  if (reasons.length < 3 && isDayTrain(c.train)) {
    reasons.push({ text: t(language, "reason.dayTrain", { time: c.train.arrival }), resultId: trainResultId });
  }
  if (reasons.length < 3 && c === cheapest) {
    reasons.push({ text: t(language, "reason.cheapest", { fare: c.fare }), resultId: trainResultId });
  }
  if (reasons.length < 3) {
    reasons.push({
      text: t(language, "reason.avl", { value: c.availabilityValue, station: c.train.fromCode }),
      resultId: trainResultId,
    });
  }

  return reasons.slice(0, 3);
}

function buildWarnings(c: ScoredCandidate): Warning[] {
  const warnings: Warning[] = [];
  if (c.isSpecial) warnings.push("special_train");
  if (c.oversubscribed) warnings.push("oversubscribed");
  const avgDelay = avgDelayMinOf(c);
  if (avgDelay != null && avgDelay >= 30) warnings.push("long_delay");
  if (confirmProbabilityOf(c) < 0.4) warnings.push("low_confirm_chance");
  if (isLateArrival(c.train.arrival)) warnings.push("late_arrival");
  return warnings;
}

function buildCandidate(
  c: ScoredCandidate,
  role: "primary" | "backup",
  language: Language,
  journeyIso: string,
  earliestArrival: ScoredCandidate | undefined,
  cheapest: ScoredCandidate | undefined,
): Candidate {
  return {
    resultId: c.train.resultId,
    trainNumber: c.train.trainNumber,
    classCode: c.classCode,
    date: journeyIso,
    role,
    reasons: buildReasons(c, language, earliestArrival, cheapest),
    warnings: buildWarnings(c),
  };
}

/**
 * Ranks train/class pairs in code (PRD §11's fallback path) and returns a
 * grounded-shape PlanProposal. Callers still pass this through
 * tools.propose_plan.execute so grounding.ts validates every citation.
 */
export function rankPlan(input: RankPlanInput): PlanProposal {
  const { trains, reliability, confirmations, slots, language, now } = input;
  const journeyIso = journeyDate(now);
  const classCode = slots.classCode;

  const scored: ScoredCandidate[] = [];
  for (const train of trains) {
    const cls = (classCode ? train.classes.find((c) => c.code === classCode) : train.classes[0]) ?? train.classes[0];
    if (!cls) continue;
    scored.push({
      train,
      classCode: cls.code,
      fare: cls.fare,
      availabilityValue: cls.availability.value,
      confirmChanceFallback: cls.availability.confirmChance,
      onTimePctFallback: train.reliability?.onTimePct ?? 50,
      isSpecial: train.isSpecial,
      oversubscribed: train.plannedCount > train.seats,
      reliability: reliability.get(train.trainNumber),
      confirmation: confirmations.get(`${train.trainNumber}:${cls.code}`),
      score: 0,
    });
  }

  if (scored.length === 0) {
    return notFoundProposal(slots, language);
  }

  for (const c of scored) c.score = scoreCandidate(c, slots.preferences);

  // Specials and oversubscribed trains are backups at best: they are only
  // eligible for the primary slot when no regular alternative exists at all.
  const eligible = [...scored].filter((c) => !c.isSpecial && !c.oversubscribed).sort(byScoreDesc);
  const constrained = [...scored].filter((c) => c.isSpecial || c.oversubscribed).sort(byScoreDesc);

  const primary = eligible[0] ?? constrained[0];
  const backups = scored
    .filter((c) => c !== primary)
    .sort(byScoreDesc)
    .slice(0, 2);

  const earliestArrival = [...scored].sort((a, b) => toMinutes(a.train.arrival) - toMinutes(b.train.arrival))[0];
  const cheapest = [...scored].sort((a, b) => a.fare - b.fare)[0];

  const candidates: Candidate[] = [
    buildCandidate(primary, "primary", language, journeyIso, earliestArrival, cheapest),
    ...backups.map((b) => buildCandidate(b, "backup", language, journeyIso, earliestArrival, cheapest)),
  ];

  return {
    status: "found",
    slots,
    candidates,
    suggestions: [],
    disclaimer: DISCLAIMER,
  };
}
