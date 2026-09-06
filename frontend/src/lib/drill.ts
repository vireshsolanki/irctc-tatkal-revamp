import { findClass, findTrain, type Train, type TrainResult } from "./contract";

export const DRILL_SHARD = { trainId: "12658", classCode: "SL", dateOffsetDays: 2 } as const;

/** IST calendar date `offsetDays` after `nowEpoch`, YYYY-MM-DD. Default: day after tomorrow, so tomorrow's planner demo keeps its seats. */
export function drillDate(nowEpoch: number = Date.now(), offsetDays: number = DRILL_SHARD.dateOffsetDays): string {
  const ist = new Date(nowEpoch + 5.5 * 3_600_000);
  ist.setUTCDate(ist.getUTCDate() + offsetDays);
  return ist.toISOString().slice(0, 10);
}

export function drillFare(trains: Array<Train | TrainResult>): number {
  const train = findTrain(trains as Train[], DRILL_SHARD.trainId);
  return train ? findClass(train, DRILL_SHARD.classCode).fare : 0;
}

export function drillLabel(date: string): string { return `${DRILL_SHARD.trainId} · ${DRILL_SHARD.classCode} · ${date}`; }
