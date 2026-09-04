"use client";

import type React from "react";
import { Button } from "../Button";
import { BoardHeader } from "../BoardHeader";
import { ReliabilityBadges } from "./ReliabilityBadges";
import { DemandBar } from "./DemandBar";
import { useT } from "@/i18n/use-t";
import type { TrainResult, Warning } from "@/agent/schemas";

export interface TrainCardProps {
  train: TrainResult & { boardingStation?: string };
  classCode: string;
  role?: "primary" | "backup";
  reasons?: string[];
  warnings?: Warning[];
  why?: React.ReactNode;
  onUse?: () => void;
  onBackup?: () => void;
  disabled?: boolean;
}

export function TrainCard({
  train,
  classCode,
  role,
  reasons,
  warnings,
  why,
  onUse,
  onBackup,
  disabled = false,
}: TrainCardProps) {
  const t = useT();

  const hours = Math.floor(train.durationMin / 60);
  const minutes = train.durationMin % 60;
  const durationStr = `${hours}h ${minutes}m`;

  const targetClass = train.classes.find((c) => c.code === classCode) ?? train.classes[0];

  const state = targetClass?.availability.state;
  const stateColor =
    state === "AVL" ? "text-clear" : state === "WL" ? "text-held" : state === "RAC" ? "text-caution" : "text-muted";

  const rawStation = (train.boardingStation ?? train.from).trim();
  const firstWord = rawStation.split(/\s+/)[0] ?? "";
  const station = firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
  const [availBefore, availAfter] = t("card.availFrom", { value: "\0", station }).split("\0");

  const warningLabels: Record<Warning, string> = {
    special_train: t("card.special"),
    oversubscribed: t("card.oversubscribed"),
    long_delay: "Often runs late",
    low_confirm_chance: "Low confirmation chance",
    late_arrival: "Arrives late at night",
    fog_season: "Fog season delays",
    festival_rush: "Festival rush",
  };

  const estimateText = t("common.estimate") !== "common.estimate" ? t("common.estimate") : "estimate";

  const odds = (() => {
    const raw = targetClass?.availability.confirmChance;
    if (raw === null || raw === undefined) return null;
    if (raw > 0 && raw <= 1) return Math.round(raw * 100);
    if (raw >= 0 && raw <= 100) return Math.round(raw);
    return null;
  })();

  // ReliabilityBadges already surfaces the special-train notice (via `isSpecial`); drop the
  // duplicate "special_train" warning line here so the same sentence isn't shown twice.
  const displayWarnings = (warnings ?? []).filter((w) => !(w === "special_train" && train.isSpecial));

  return (
    <div className="space-y-3 rounded-2xl border border-hairline bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <BoardHeader name={train.name} number={train.trainNumber} />
          <span className="font-semibold text-ink">{train.name}</span>
          {role && (
            <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-medium text-ink">
              {role === "primary" ? "Primary" : "Backup"}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-sm text-ink">
        <span>{train.departure} {train.from} → {train.arrival} {train.to}</span>
        <span className="text-muted">({durationStr})</span>
      </div>

      {targetClass && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="text-ink">
            <span>₹{targetClass.fare} + ₹{targetClass.tatkalCharge} Tatkal</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-muted">
              {availBefore}
              <span className={`font-bold ${stateColor}`}>{targetClass.availability.value}</span>
              {availAfter} · {t("card.tatkalSeats", { seats: train.seats })}
            </span>
            {odds !== null && (
              <span className="text-xs text-muted">
                {odds}% ({estimateText})
              </span>
            )}
          </div>
        </div>
      )}

      <ReliabilityBadges reliability={train.reliability} isSpecial={train.isSpecial} />
      <DemandBar planned={train.plannedCount} seats={train.seats} />

      {displayWarnings.length > 0 && (
        <div className="space-y-1 text-xs text-held">
          {displayWarnings.map((w, idx) => <p key={idx}>{warningLabels[w] || w}</p>)}
        </div>
      )}

      {reasons && reasons.length > 0 && (
        <ul className="list-inside list-disc space-y-0.5 text-xs text-muted">
          {reasons.map((r, idx) => <li key={idx}>{r}</li>)}
        </ul>
      )}

      {why && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-medium text-ink hover:underline">
            {t("card.why")}
          </summary>
          <div className="mt-1">{why}</div>
        </details>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-2">
        <Button
          tone="primary"
          className="!bg-saffron !text-chrome focus-visible:outline-saffron"
          onClick={onUse}
          disabled={disabled}
        >
          {t("card.usePlan")}
        </Button>
        <Button tone="secondary" onClick={onBackup} disabled={disabled}>
          {t("card.backup")}
        </Button>
      </div>
    </div>
  );
}
