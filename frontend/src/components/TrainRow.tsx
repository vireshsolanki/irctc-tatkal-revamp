"use client";

import { BoardHeader } from "./BoardHeader";
import { Button } from "./Button";
import { FreshnessLabel } from "./FreshnessLabel";
import { SignalStrip } from "./SignalStrip";
import { findClass, stationLabel } from "@/lib/contract";
import type { AvailabilityState, Train } from "@/lib/contract";

const semantic: Record<AvailabilityState, { text: string; fill: string; accent: string }> = {
  AVL: { text: "text-clear", fill: "bg-clear", accent: "accent-clear" },
  RAC: { text: "text-caution", fill: "bg-caution", accent: "accent-caution" },
  WL: { text: "text-held", fill: "bg-held", accent: "accent-held" },
  CLOSED: { text: "text-muted", fill: "bg-muted", accent: "accent-muted" },
};

export function TrainRow({ train, date, classCode, generatedAt, onDate, onClass, onSchedule, onArm }: {
  train: Train;
  date: string;
  classCode: string | null;
  generatedAt: number;
  onDate: (date: string) => void;
  onClass: (code: string) => void;
  onSchedule: (trainId: string) => void;
  onArm: (train: Train, classCode: string) => void;
}) {
  const active = findClass(train, classCode);
  const day = active.availability.find((item) => item.date === date) ?? active.availability[0];
  const tone = semantic[day.state];
  const estimate = day.confirmChance === null ? "est. unavailable" : `~${day.confirmChance}% confirms`;
  return <article className="train-row">
    <div className="train-row-top">
      <BoardHeader name={train.name} number={train.number} />
      <button className="schedule-link" onClick={() => onSchedule(train.id)}>View schedule</button>
    </div>
    <div className="journey-times">
      <div><strong>{train.departure}</strong><span>{stationLabel(train.from)}</span></div>
      <p>{train.duration}</p>
      <div><strong>{train.arrival}</strong><span>{stationLabel(train.to)}</span></div>
    </div>
    <div className="class-line">
      <div className="class-tabs">
        {train.classes.map((item) => <button key={item.code} aria-pressed={item.code === active.code} onClick={() => onClass(item.code)} className={`class-tab ${item.code === active.code ? "class-tab-on" : ""}`}>{item.label}</button>)}
      </div>
      <span>₹{active.fare.toLocaleString("en-IN")}</span>
      <FreshnessLabel generatedAt={generatedAt} />
    </div>
    <SignalStrip days={active.availability} selectedDate={date} onSelect={onDate} />
    <div className="availability-line">
      <span className={`availability-dot ${tone.fill}`} />
      <strong className={tone.text}>{day.value} · {estimate}</strong>
      <span>Estimate based on illustrative availability</span>
      <meter min={0} max={100} value={day.confirmChance ?? 0} className={tone.accent} />
    </div>
    <Button onClick={() => onArm(train, active.code)}>Arm booking race →</Button>
  </article>;
}
