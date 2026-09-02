import type { AvailabilityDay, AvailabilityState, ReliabilitySummary, Train, TrainClass, TrainResult } from "@/lib/contract";
import type { FallbackKind } from "@/lib/plans";

/**
 * Pure "next best option" ranker. Given the whole trains matrix (one
 * fetchTrains call already returns every train × class × 7 days with
 * confirmChance) and the plan that just sold out, produce ranked
 * alternatives. No I/O — works identically in mock mode and live mode, so the
 * suggester screenshots deterministically.
 */

export interface Suggestion {
  kind: FallbackKind;
  rankLabel: string;
  trainId: string;
  trainName: string;
  classCode: string;
  classLabel: string;
  date: string;
  state: AvailabilityState;
  availabilityValue: string;
  confirmChance: number | null;
  farePerPassenger: number;
  fareTotal: number;
  fareDeltaTotal: number;
  departure: string;
  departureDeltaMinutes: number;
  waitlistDepth?: number;
  score: number;
  isWaitlist: boolean;
  reliability?: ReliabilitySummary;
  isSpecial?: boolean;
}

export interface RankInput {
  trains: Array<Train | TrainResult>;
  originTrainId: string;
  originClassCode: string;
  originDate: string;
  passengerCount: number;
  /** Optional live enrichment keyed by `keyOf(train, class, date)`. */
  enrich?: {
    fillRatio?: Record<string, number>; // occupiedLegs / (berths*legs), 0..1
    waitlistDepth?: Record<string, number>;
  };
  /** How many non-waitlist alternatives to surface (default 3). */
  limit?: number;
}

export function keyOf(trainId: string, classCode: string, date: string): string {
  return `${trainId}|${classCode}|${date}`;
}

function availabilityFor(cls: TrainClass, date: string): AvailabilityDay | undefined {
  return cls.availability.find((day) => day.date === date);
}

function parseCount(value: string): number {
  const match = value.match(/-?\d[\d,]*/);
  return match ? Number(match[0].replace(/,/g, "")) : 0;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((part) => Number(part));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

const RANK_LABELS = ["Best alternative", "Also strong", "Worth a look", "Another option"];

/** A day is bookable-as-alternative if it's not CLOSED and not the base "Not open" day. */
function isBookable(day: AvailabilityDay | undefined): day is AvailabilityDay {
  return Boolean(day) && day!.state !== "CLOSED" && day!.confirmChance !== null;
}

interface Raw {
  kind: FallbackKind;
  train: Train | TrainResult;
  cls: TrainClass;
  day: AvailabilityDay;
}

export function rankAlternatives(input: RankInput): Suggestion[] {
  const { trains, originTrainId, originClassCode, originDate, passengerCount } = input;
  const limit = input.limit ?? 3;
  const originTrain = trains.find((train) => train.id === originTrainId);
  const originClass = originTrain?.classes.find((cls) => cls.code === originClassCode);
  const originFareTotal = (originClass?.fare ?? 0) * passengerCount;
  const originDeparture = originTrain?.departure ?? "00:00";
  const originDepMinutes = toMinutes(originDeparture);

  const raw: Raw[] = [];
  for (const train of trains) {
    for (const cls of train.classes) {
      // same train, other class, same date
      if (train.id === originTrainId) {
        if (cls.code !== originClassCode) {
          const day = availabilityFor(cls, originDate);
          if (isBookable(day)) raw.push({ kind: "same-train-class", train, cls, day });
        }
        // same train + class, adjacent dates (±1 running day)
        if (cls.code === originClassCode) {
          for (const day of cls.availability) {
            if (day.date !== originDate && isBookable(day)) {
              raw.push({ kind: "other-date", train, cls, day });
            }
          }
        }
      } else {
        // other train, same date, any class
        const day = availabilityFor(cls, originDate);
        if (isBookable(day)) raw.push({ kind: "other-train", train, cls, day });
      }
    }
  }

  const scored: Suggestion[] = raw.map((item) => {
    const confirmChance = item.day.confirmChance ?? 0;
    const availCount = item.day.state === "AVL" || item.day.state === "RAC" ? parseCount(item.day.value) : 0;
    const wlPenalty = item.day.state === "WL" ? parseCount(item.day.value) : 0;
    const fareTotal = item.cls.fare * passengerCount;
    const fareDeltaTotal = fareTotal - originFareTotal;
    const departureDeltaMinutes = toMinutes(item.train.departure) - originDepMinutes;
    const farePenalty = Math.max(0, fareDeltaTotal / passengerCount) / 500; // per ₹500/passenger over
    const departurePenalty = Math.abs(departureDeltaMinutes) / 240; // gentle tiebreak; keeps confirmChance dominant
    const datePenalty = item.kind === "other-date" ? 4 : 0;
    const fillRatio = input.enrich?.fillRatio?.[keyOf(item.train.id, item.cls.code, item.day.date)] ?? 0;

    const hasSpecial = "isSpecial" in item.train && Boolean(item.train.isSpecial);
    const reliability = "reliability" in item.train ? item.train.reliability : undefined;
    const isSpecial = "isSpecial" in item.train ? item.train.isSpecial : undefined;

    // Scoring adjustment: subtract 5 from score when isSpecial is true,
    // and subtract Math.min(10, avgDelayMin / 6) when reliability is present.
    const specialPenalty = hasSpecial ? 5 : 0;
    const delayPenalty = reliability ? Math.min(10, reliability.avgDelayMin / 6) : 0;

    const score =
      confirmChance +
      availCount * 0.05 -
      wlPenalty * 0.2 -
      farePenalty -
      departurePenalty -
      datePenalty -
      fillRatio * 6 -
      specialPenalty -
      delayPenalty;

    return {
      kind: item.kind,
      rankLabel: "",
      trainId: item.train.id,
      trainName: item.train.name,
      classCode: item.cls.code,
      classLabel: item.cls.label,
      date: item.day.date,
      state: item.day.state,
      availabilityValue: item.day.value,
      confirmChance: item.day.confirmChance,
      farePerPassenger: item.cls.fare,
      fareTotal,
      fareDeltaTotal,
      departure: item.train.departure,
      departureDeltaMinutes,
      score,
      isWaitlist: false,
      ...(reliability !== undefined ? { reliability } : {}),
      ...(isSpecial !== undefined ? { isSpecial } : {}),
    };
  });

  // Tatkal bookers usually want their chosen date. Surface same-date
  // alternatives (switch class / switch train) ahead of date-shifted options,
  // then rank each group by confirm likelihood.
  scored.sort((a, b) => {
    const aShift = a.kind === "other-date" ? 1 : 0;
    const bShift = b.kind === "other-date" ? 1 : 0;
    if (aShift !== bShift) return aShift - bShift;
    return b.score - a.score;
  });
  const top: Suggestion[] = scored.slice(0, limit).map((suggestion, index) => ({
    ...suggestion,
    rankLabel: RANK_LABELS[index] ?? RANK_LABELS[RANK_LABELS.length - 1],
  }));

  // Always-last card: join the waitlist on the original pick.
  if (originTrain && originClass) {
    const originDay = availabilityFor(originClass, originDate);
    const depth = input.enrich?.waitlistDepth?.[keyOf(originTrainId, originClassCode, originDate)] ?? parseCount(originDay?.value ?? "");
    const originReliability = "reliability" in originTrain ? originTrain.reliability : undefined;
    const originIsSpecial = "isSpecial" in originTrain ? originTrain.isSpecial : undefined;
    top.push({
      kind: "waitlist",
      rankLabel: "Keep your original",
      trainId: originTrainId,
      trainName: originTrain.name,
      classCode: originClassCode,
      classLabel: originClass.label,
      date: originDate,
      state: "WL",
      availabilityValue: originDay?.value ?? "WL",
      confirmChance: originDay?.confirmChance ?? null,
      farePerPassenger: originClass.fare,
      fareTotal: originFareTotal,
      fareDeltaTotal: 0,
      departure: originTrain.departure,
      departureDeltaMinutes: 0,
      waitlistDepth: depth > 0 ? depth : undefined,
      score: -Infinity,
      isWaitlist: true,
      ...(originReliability !== undefined ? { reliability: originReliability } : {}),
      ...(originIsSpecial !== undefined ? { isSpecial: originIsSpecial } : {}),
    });
  }

  return top;
}

/** "+₹755 total" / "same fare" / "−₹200 total". */
export function fareDeltaLabel(deltaTotal: number): string {
  if (deltaTotal === 0) return "same fare";
  const sign = deltaTotal > 0 ? "+" : "−";
  return `${sign}₹${Math.abs(deltaTotal).toLocaleString("en-IN")} total`;
}

/** "leaves 3h 12m earlier" / "leaves 45m later" / "same departure". */
export function departureDeltaLabel(deltaMinutes: number): string {
  if (deltaMinutes === 0) return "same departure";
  const abs = Math.abs(deltaMinutes);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  const parts = [hours > 0 ? `${hours}h` : "", minutes > 0 ? `${minutes}m` : ""].filter(Boolean).join(" ");
  return `leaves ${parts} ${deltaMinutes < 0 ? "earlier" : "later"}`;
}
