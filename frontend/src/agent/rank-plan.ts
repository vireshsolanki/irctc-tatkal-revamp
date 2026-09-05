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

function isLateArrival(arrival: string): boolean {
  const mins = toMinutes(arrival);
  return mins >= LATE_NIGHT_START_MIN || mins < EARLY_MORNING_END_MIN;
}

function isDayTrain(train: TrainResult): boolean {
  return train.durationMin <= DAY_TRAIN_MAX_DURATION_MIN && !isLateArrival(train.arrival);
}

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

const STATE_PRIORITY: Record<string, number> = {
  AVL: 4,
  RAC: 3,
  WL: 2,
  CLOSED: 1,
};

function pickBestClass(classes: TrainResult["classes"]): TrainResult["classes"][0] | undefined {
  if (!classes || classes.length === 0) return undefined;
  return [...classes].sort((a, b) => {
    const prioA = STATE_PRIORITY[a.availability.state] ?? 0;
    const prioB = STATE_PRIORITY[b.availability.state] ?? 0;
    if (prioA !== prioB) return prioB - prioA;
    const confA = a.availability.confirmChance ?? -1;
    const confB = b.availability.confirmChance ?? -1;
    if (confA !== confB) return confB - confA;
    return a.fare - b.fare;
  })[0];
}

function buildReasons(
  c: ScoredCandidate,
  language: Language,
  earliestArrival: ScoredCandidate | undefined,
  cheapest: ScoredCandidate | undefined,
  maxDelayGiven?: boolean,
): Candidate["reasons"] {
  const reasons: Candidate["reasons"] = [];
  const trainResultId = c.train.resultId;

  if (maxDelayGiven) {
    const avg = avgDelayMinOf(c) ?? 0;
    const onTime = onTimePctOf(c);
    const citeId = c.reliability?.resultId ?? trainResultId;
    reasons.push({
      text: t(language, "reason.delay", { minutes: Math.round(avg), pct: Math.round(onTime) }),
      resultId: citeId,
    });
  } else if (c.reliability) {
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
  maxDelayGiven?: boolean,
): Candidate {
  return {
    resultId: c.train.resultId,
    trainNumber: c.train.trainNumber,
    classCode: c.classCode,
    date: journeyIso,
    role,
    reasons: buildReasons(c, language, earliestArrival, cheapest, maxDelayGiven),
    warnings: buildWarnings(c),
  };
}

export function rankPlan(input: RankPlanInput): PlanProposal {
  const { trains, reliability, confirmations, slots, language, now } = input;
  const journeyIso = journeyDate(now);
  const classCode = slots.classCode;

  let candidatesPool: ScoredCandidate[] = [];
  for (const train of trains) {
    const cls = classCode ? train.classes.find((c) => c.code === classCode) : pickBestClass(train.classes);
    if (!cls) continue;
    candidatesPool.push({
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

  if (candidatesPool.length === 0) {
    return notFoundProposal(slots, language);
  }

  const constraintUnmet: Array<"maxDelayMin" | "avoidSpecial" | "departAfter" | "departBefore"> = [];

  // Constraints before scoring:
  if (slots.preferences?.maxDelayMin != null) {
    const limit = slots.preferences.maxDelayMin;
    const filtered = candidatesPool.filter((c) => {
      const avg = avgDelayMinOf(c);
      return avg != null && avg <= limit;
    });
    if (filtered.length > 0) {
      candidatesPool = filtered;
    } else {
      constraintUnmet.push("maxDelayMin");
    }
  }

  if (slots.preferences?.avoidSpecial) {
    const filtered = candidatesPool.filter((c) => !c.isSpecial);
    if (filtered.length > 0) {
      candidatesPool = filtered;
    } else {
      constraintUnmet.push("avoidSpecial");
    }
  }

  for (const c of candidatesPool) c.score = scoreCandidate(c, slots.preferences);

  const eligible = [...candidatesPool].filter((c) => !c.isSpecial && !c.oversubscribed).sort(byScoreDesc);
  const constrained = [...candidatesPool].filter((c) => c.isSpecial || c.oversubscribed).sort(byScoreDesc);

  const primary = eligible[0] ?? constrained[0];
  const backups = candidatesPool
    .filter((c) => c !== primary)
    .sort(byScoreDesc)
    .slice(0, 1);

  const earliestArrival = [...candidatesPool].sort((a, b) => toMinutes(a.train.arrival) - toMinutes(b.train.arrival))[0];
  const cheapest = [...candidatesPool].sort((a, b) => a.fare - b.fare)[0];
  const maxDelayGiven = slots.preferences?.maxDelayMin != null;

  const candidates: Candidate[] = [
    buildCandidate(primary, "primary", language, journeyIso, earliestArrival, cheapest, maxDelayGiven),
    ...backups.map((b) => buildCandidate(b, "backup", language, journeyIso, earliestArrival, cheapest, maxDelayGiven)),
  ];

  return {
    status: "found",
    slots,
    candidates,
    suggestions: [],
    disclaimer: DISCLAIMER,
    ...(constraintUnmet.length > 0 ? { constraintUnmet } : {}),
  };
}
