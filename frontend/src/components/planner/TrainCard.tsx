"use client";

import type React from "react";
import { ChevronRight } from "lucide-react";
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

function parseMinutes(timeStr: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(timeStr);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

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

  const depMinutes = parseMinutes(train.departure);
  const durationMin = train.durationMin;
  const isNextDay = depMinutes !== null && typeof durationMin === "number" && !isNaN(durationMin) && depMinutes + durationMin >= 1440;

  return (
    <div className={`space-y-3 rounded-card border bg-surface p-5 text-ink shadow-level-1 transition-shadow duration-200 ease-out-quint hover:shadow-level-2 ${role === "primary" ? "border-rail/40" : "border-hairline"}`}>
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
        <span className="text-lg font-semibold tracking-tight text-ink">{train.name}</span>
        <span className="font-mono text-xs tabular-nums text-muted">{train.trainNumber}</span>
      </div>

      <div>
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-xl font-semibold tabular-nums text-ink">
            {train.departure}
          </span>
          <div className="flex flex-1 flex-col items-center px-1.5">
            <span className="pb-1 whitespace-nowrap text-[11px] text-muted">{durationStr}</span>
            <span className="relative h-px w-full bg-hairline" />
          </div>
          <div className="flex items-baseline gap-1">
            <span className="font-mono text-xl font-semibold tabular-nums text-ink">
              {train.arrival}
            </span>
            {isNextDay ? (
              <span
                className="whitespace-nowrap text-[10px] font-semibold text-saffron"
                aria-label={t("landing.gallery.nextDay")}
              >
                +1
              </span>
            ) : null}
          </div>
        </div>
        <div className="mt-1 flex items-center justify-between text-xs text-muted">
          <span className="truncate">{train.from}</span>
          <span className="truncate">{train.to}</span>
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
              key={cls.code}
              type="button"
              disabled={disabled}
              onClick={() => onPickClass?.(cls.code)}
              className={`flex min-h-11 min-w-[76px] flex-col items-center justify-center rounded-control px-2.5 py-1.5 text-xs transition-[border-color,background-color,box-shadow] duration-150 ease-out-quint focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron disabled:cursor-not-allowed disabled:opacity-50 ${
                isChosen ? "border-2 border-ink bg-surface shadow-level-1" : "border border-hairline bg-canvas hover:bg-surface"
              }`}
            >
              <span className="font-bold text-ink">{cls.code}</span>
              <span className={`text-[10px] font-semibold tabular-nums ${clsColor}`}>{label}</span>
            </button>
          );
        })}
      </div>

      <div className="border-t border-hairline pt-3 space-y-2 text-xs">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">{t("card.tomorrow", { date: dateStr })}</span>
          <div className="flex items-center gap-1 font-mono text-[11px]" aria-label="Runs on days">
            {WEEK_DAYS.map(({ l, d }, idx) => (
              <span key={idx} className={train.runsOn?.includes(d) ?? true ? "font-bold text-ink" : "text-disabled-ash"}>{l}</span>
            ))}
          </div>
        </div>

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

        {train.stops && train.stops.length > 0 && (
          <details className="group text-xs text-muted">
            <summary className="flex items-center gap-1.5 cursor-pointer font-medium text-ink">
              <ChevronRight className="size-3.5 shrink-0 transition-transform duration-200 group-open:rotate-90" aria-hidden="true" />
              <span>{t("card.route")}</span>
            </summary>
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

        {displayWarnings.length > 0 && (
          <div className="space-y-1 text-xs text-held">
            {displayWarnings.map((w, idx) => <p key={idx}>{WARN_KEYS[w] ? t(WARN_KEYS[w]) : w}</p>)}
          </div>
        )}

        {reasons && reasons.length > 0 && (
          <ul className="list-disc pl-4 space-y-0.5 text-xs text-muted">
            {reasons.map((r, idx) => <li key={idx}>{r}</li>)}
          </ul>
        )}

        {why && (
          <details className="group text-xs text-muted">
            <summary className="flex items-center gap-1.5 cursor-pointer font-medium text-ink">
              <ChevronRight className="size-3.5 shrink-0 transition-transform duration-200 group-open:rotate-90" aria-hidden="true" />
              <span>{t("card.why")}</span>
            </summary>
            <div className="mt-1">{why}</div>
          </details>
        )}
      </div>

      <div className="flex items-center gap-2 pt-1">
        <Button tone="primary" pill onClick={onBook ?? onUse} disabled={disabled}>{t("card.book")}</Button>
        <Button tone="secondary" pill size="sm" onClick={onBackup} disabled={disabled}>{t("card.backup")}</Button>
      </div>
    </div>
  );
}
