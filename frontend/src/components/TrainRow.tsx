"use client";

import { BoardHeader } from "./BoardHeader";
import { Button } from "./Button";
import { FreshnessLabel } from "./FreshnessLabel";
import { findClass, stationLabel } from "@/lib/contract";
import type { AvailabilityState, Train } from "@/lib/contract";
import { deriveWindow, formatOpensAt } from "@/lib/window";

const semantic: Record<AvailabilityState, { text: string; fill: string; accent: string }> = {
  AVL: { text: "text-clear", fill: "bg-clear", accent: "accent-clear" },
  RAC: { text: "text-caution", fill: "bg-caution", accent: "accent-caution" },
  WL: { text: "text-held", fill: "bg-held", accent: "accent-held" },
  CLOSED: { text: "text-muted", fill: "bg-muted", accent: "accent-muted" },
};

export function TrainRow({ train, classCode, generatedAt, nowEpoch, tatkalDate, onClass, onCreate }: {
  train: Train;
  classCode: string | null;
  generatedAt: number;
  /** Server clock — decides whether the Tatkal window has opened yet. */
  nowEpoch: number;
  /** The single journey date this plan books against. */
  tatkalDate: string;
  onClass: (code: string) => void;
  /** Create a plan for this train using the resolved class + the Tatkal date. */
  onCreate: (train: Train, classCode: string, date: string) => void;
}) {
  const active = findClass(train, classCode);
  const tatkalWindow = deriveWindow(train.id, active.code, tatkalDate, nowEpoch);
  const upcoming = tatkalWindow?.state === "upcoming";
  const day = active.availability.find((item) => item.date === tatkalDate);
  const tone = day ? semantic[day.state] : semantic.CLOSED;
  const estimate = day?.confirmChance == null ? "est. unavailable" : `~${day.confirmChance}% confirms`;
  return <article className="train-row rounded-card border border-hairline bg-surface p-5 shadow-level-1">
    <div className="train-row-top">
      <BoardHeader name={train.name} number={train.number} />
    </div>
    <div className="journey-times">
      <div><strong>{train.departure}</strong><span>{stationLabel(train.from)}</span></div>
      <p>{train.duration}</p>
      <div><strong>{train.arrival}</strong><span>{stationLabel(train.to)}</span></div>
    </div>
    <div className="class-line">
      <div className="class-tabs">
        {train.classes.map((item) => <button key={item.code} aria-pressed={item.code === active.code} onClick={() => onClass(item.code)} className={`class-tab rounded-full transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron ${item.code === active.code ? "class-tab-on" : ""}`}>{item.label}</button>)}
      </div>
      <span className="font-bold tabular-nums">₹{active.fare.toLocaleString("en-IN")}</span>
      <FreshnessLabel generatedAt={generatedAt} />
    </div>
    {upcoming ? (
      <div className="availability-line">
        <span className="availability-dot bg-muted" />
        <strong className="text-muted">Tatkal opens {formatOpensAt(tatkalWindow)} IST</strong>
        <span>Booking opens the day before departure — no waitlist yet</span>
      </div>
    ) : (
      <div className="availability-line">
        <span className={`availability-dot ${tone.fill}`} />
        <strong className={tone.text}>{day?.value ?? "Not open"} · {estimate}</strong>
        <span>Estimate based on illustrative availability</span>
        <meter min={0} max={100} value={day?.confirmChance ?? 0} className={tone.accent} />
      </div>
    )}
    <Button tone="primary" onClick={() => onCreate(train, active.code, tatkalDate)}>Schedule this plan →</Button>
  </article>;
}
