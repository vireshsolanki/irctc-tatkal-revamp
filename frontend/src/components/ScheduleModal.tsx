"use client";
import { useRouter } from "next/navigation";
import { stationLabel } from "@/lib/contract";
import type { Train } from "@/lib/contract";
import "./schedule-modal.css";

export function ScheduleModal({ train }: { train: Train }) {
  const router = useRouter();
  const stationIndex = (name: string) => train.schedule.findIndex((station) => station.name.toUpperCase() === name.toUpperCase());
  const from = Math.max(0, stationIndex(train.from));
  const to = stationIndex(train.to) === -1 ? train.schedule.length - 1 : stationIndex(train.to);
  const journey = train.schedule.slice(from, to + 1);
  const earlier = from;
  const later = train.schedule.length - 1 - to;
  return <div className="schedule-scrim" role="presentation" onMouseDown={() => router.back()}><section className="schedule-modal" role="dialog" aria-modal="true" aria-labelledby="schedule-title" onMouseDown={(event) => event.stopPropagation()}><header><h2 id="schedule-title">Train schedule · {train.number}</h2><button aria-label="Close schedule" onClick={() => router.back()}>×</button></header><div className="schedule-route"><span>{train.name}</span><strong>{stationLabel(train.from)} → {stationLabel(train.to)}</strong></div>{earlier > 0 && <p className="schedule-fold">▸ {earlier} earlier station{earlier > 1 ? "s" : ""}</p>}<ol>{journey.map((station, index) => <li key={station.code} className={index === 0 || index === journey.length - 1 ? "journey-station" : ""}><span>{station.code}</span><strong>{station.name}</strong><time>{station.time}</time><em>Day {station.dayOffset}</em></li>)}</ol>{later > 0 && <p className="schedule-fold">▸ {later} later station{later > 1 ? "s" : ""}</p>}</section></div>;
}
