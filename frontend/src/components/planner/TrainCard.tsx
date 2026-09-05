"use client";

import type React from "react";
import { Button } from "../Button";
import { ReliabilityBadges } from "./ReliabilityBadges";
import { DemandBar } from "./DemandBar";
import { useT } from "@/i18n/use-t";
import type { TrainResult, Warning } from "@/agent/schemas";

export interface TrainCardProps {
  train: TrainResult & { boardingStation?: string };
  classCode: string;
  selectedClass?: string;
  role?: "primary" | "backup";
  reasons?: string[];
  warnings?: Warning[];
  why?: React.ReactNode;
  onPickClass?: (code: string) => void;
  onBook?: () => void;
  onUse?: () => void;
  onBackup?: () => void;
  disabled?: boolean;
}

const WEEK_DAYS = [{ l: "M", d: 1 }, { l: "T", d: 2 }, { l: "W", d: 3 }, { l: "T", d: 4 }, { l: "F", d: 5 }, { l: "S", d: 6 }, { l: "S", d: 0 }];
const WARN_KEYS: Record<string, string> = { special_train: "card.special", oversubscribed: "card.oversubscribed" };

export function TrainCard({
  train, classCode, selectedClass, role, reasons, warnings, why,
  onPickClass, onBook, onUse, onBackup, disabled = false,
}: TrainCardProps) {
  const t = useT();
  const chosenClass = selectedClass ?? classCode;
  const targetClass = train.classes.find((c) => c.code === chosenClass) ?? train.classes[0];
  const durationStr = `${Math.floor(train.durationMin / 60)}h ${train.durationMin % 60}m`;
  const state = targetClass?.availability.state;
  const stateColor = state === "AVL" ? "text-clear" : state === "WL" ? "text-held" : state === "RAC" ? "text-caution" : "text-muted";

  const rawStation = (train.boardingStation ?? train.from).trim();
  const firstWord = rawStation.split(/\s+/)[0] ?? "";
  const station = firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
  const [availBefore, availAfter] = t("card.availFrom", { value: "\0", station }).split("\0");

  const odds = targetClass?.availability.confirmChance != null ? Math.round(targetClass.availability.confirmChance > 1 ? targetClass.availability.confirmChance : targetClass.availability.confirmChance * 100) : null;
  const displayWarnings = (warnings ?? []).filter((w) => !(w === "special_train" && train.isSpecial));
  const dateMatch = train.date.match(/-(\d{2})-(\d{2})$/);
  const dateStr = dateMatch ? `${parseInt(dateMatch[2], 10)} Sep` : "5 Sep";

  return (
    <div className="space-y-3 rounded-2xl border border-hairline bg-surface p-4 text-ink">
      <div className="flex items-center justify-between gap-2">
        <div>
          {role === "primary" && <span className="rounded-full bg-saffron-soft px-2.5 py-0.5 text-xs font-semibold text-ink">★ {t("card.topMatch")}</span>}
          {role === "backup" && <span className="rounded-full border border-hairline bg-canvas px-2.5 py-0.5 text-xs font-medium text-muted">{t("card.backup")}</span>}
        </div>
        <div>
          {state === "AVL" && <span className="rounded-full bg-clear/10 px-2.5 py-0.5 text-xs font-medium text-clear">{t("card.tatkalAvailable")}</span>}
          {state === "WL" && <span className="rounded-full bg-held/10 px-2.5 py-0.5 text-xs font-medium text-held">{t("card.waitlist", { value: targetClass?.availability.value.replace(/^WL\s*/i, "") ?? "" })}</span>}
          {state === "RAC" && <span className="rounded-full bg-caution/10 px-2.5 py-0.5 text-xs font-medium text-caution">{t("card.rac", { value: targetClass?.availability.value.replace(/^RAC\s*/i, "") ?? "" })}</span>}
          {state === "CLOSED" && <span className="rounded-full border border-hairline bg-canvas px-2.5 py-0.5 text-xs font-medium text-muted">Closed</span>}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-base font-bold text-ink">{train.name}</span>
        <span className="text-sm font-medium tabular-nums text-muted">{train.trainNumber}</span>
      </div>

      <div className="flex items-center justify-between gap-2 py-1">
        <div className="min-w-0 text-left">
          <div className="truncate text-xs text-muted">{train.from}</div>
          <div className="text-xl font-bold tabular-nums text-ink">{train.departure}</div>
        </div>
        <div className="flex flex-1 flex-col items-center px-3">
          <span className="text-xs tabular-nums text-muted">{durationStr}</span>
          <div className="relative my-1 h-px w-full bg-hairline">
            <div className="absolute right-0 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-muted" />
          </div>
        </div>
        <div className="min-w-0 text-right">
          <div className="truncate text-xs text-muted">{train.to}</div>
          <div className="text-xl font-bold tabular-nums text-ink">{train.arrival}</div>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="text-muted">{t("card.tomorrow", { date: dateStr })}</span>
        <div className="flex items-center gap-1 font-mono text-[11px]" aria-label="Runs on days">
          {WEEK_DAYS.map(({ l, d }, idx) => (
            <span key={idx} className={train.runsOn?.includes(d) ?? true ? "font-bold text-ink" : "text-disabled-ash"}>{l}</span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        {train.classes.map((cls) => {
          const isChosen = cls.code === chosenClass;
          const s = cls.availability.state;
          const clsColor = s === "AVL" ? "text-clear" : s === "WL" ? "text-held" : s === "RAC" ? "text-caution" : "text-muted";
          const label = s === "AVL" ? "AVAILABLE" : s === "CLOSED" ? "Closed" : cls.availability.value;
          return (
            <button
              key={cls.code} type="button" disabled={disabled} onClick={() => onPickClass?.(cls.code)}
              className={`flex min-h-11 min-w-[76px] flex-col items-center justify-center rounded-xl px-2.5 py-1.5 text-xs transition-all focus-visible:outline-saffron ${
                isChosen ? "border-2 border-ink bg-surface shadow-xs" : "border border-hairline bg-canvas hover:bg-surface"
              }`}
            >
              <span className="font-bold text-ink">{cls.code}</span>
              <span className={`text-[10px] font-semibold tabular-nums ${clsColor}`}>{label}</span>
            </button>
          );
        })}
      </div>

      {train.stops && train.stops.length > 0 && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-medium text-ink hover:underline">{t("card.route")}</summary>
          <div className="mt-2 space-y-1.5 border-l border-hairline pl-2.5">
            {train.stops.map((stop, idx) => (
              <div key={idx} className="flex items-center justify-between text-ink">
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums text-muted">{stop.time}</span>
                  <span>{stop.name}</span>
                  <span className="text-[11px] text-muted">({stop.code})</span>
                </div>
                {stop.dayOffset > 0 && <span className="rounded bg-saffron-soft px-1.5 py-0.5 text-[10px] font-semibold text-ink">{t("card.nextDay")}</span>}
              </div>
            ))}
          </div>
        </details>
      )}

      <ReliabilityBadges reliability={train.reliability} isSpecial={train.isSpecial} compact />
      <DemandBar planned={train.plannedCount} seats={train.seats} />

      {targetClass && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-ink">₹{targetClass.fare} + ₹{targetClass.tatkalCharge} Tatkal</span>
          <span className="text-muted">
            {availBefore}<span className={`font-bold ${stateColor}`}>{targetClass.availability.value}</span>{availAfter} · {t("card.tatkalSeats", { seats: train.seats })}
            {odds !== null && ` · ${odds}%`}
          </span>
        </div>
      )}

      {displayWarnings.length > 0 && (
        <div className="space-y-1 text-xs text-held">
          {displayWarnings.map((w, idx) => <p key={idx}>{WARN_KEYS[w] ? t(WARN_KEYS[w]) : w}</p>)}
        </div>
      )}

      {reasons && reasons.length > 0 && (
        <ul className="list-inside list-disc space-y-0.5 text-xs text-muted">
          {reasons.map((r, idx) => <li key={idx}>{r}</li>)}
        </ul>
      )}

      {why && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-medium text-ink hover:underline">{t("card.why")}</summary>
          <div className="mt-1">{why}</div>
        </details>
      )}

      <div className="flex items-center gap-2 pt-1">
        <Button tone="primary" className="!rounded-full px-6 font-semibold" onClick={onBook ?? onUse} disabled={disabled}>{t("card.book")}</Button>
        <Button tone="secondary" className="!rounded-full px-4 text-xs font-normal text-muted hover:text-ink" onClick={onBackup} disabled={disabled}>{t("card.backup")}</Button>
      </div>
    </div>
  );
}
