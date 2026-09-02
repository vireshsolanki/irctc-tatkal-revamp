"use client";

import { ShieldCheck, Wallet } from "lucide-react";
import { Button } from "../Button";
import { useT } from "@/i18n/use-t";
import type { PlanProposal, Slots, TrainResult, WindowRecord } from "@/agent/schemas";

export interface PlanPanelProps {
  proposal: PlanProposal | null;
  trains: Record<string, TrainResult>;
  slots: Slots;
  window?: WindowRecord;
  walletOk?: boolean;
  aadhaarVerified?: boolean;
  saving?: boolean;
  disabled?: boolean;
  onSaveArm?: () => void;
}

export function PlanPanel({
  proposal,
  trains,
  slots,
  window,
  walletOk,
  aadhaarVerified,
  saving,
  disabled,
  onSaveArm,
}: PlanPanelProps) {
  const t = useT();
  const primary = proposal?.candidates.find((c) => c.role === "primary");
  const backups = proposal?.candidates.filter((c) => c.role === "backup") ?? [];
  const emptyText = t("plan.empty");
  const emptyLabel = emptyText === "plan.empty" ? "Pick a train to build your plan" : emptyText;

  let opensAtFormatted = "";
  if (window?.opensAt) {
    try {
      opensAtFormatted = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(window.opensAt));
    } catch {
      opensAtFormatted = window.opensAt;
    }
  }

  const windowText = window?.state === "open"
    ? (t("window.openNow") === "window.openNow" ? "Tatkal booking open now" : t("window.openNow"))
    : (t("window.opensAt", { time: opensAtFormatted }) === "window.opensAt" ? `Opens at ${opensAtFormatted}` : t("window.opensAt", { time: opensAtFormatted }));

  const passengerLabel = slots.passengers === 1
    ? t("common.passengers.one", { count: 1 })
    : t("common.passengers.many", { count: slots.passengers });

  const primaryTrain = primary ? trains[primary.trainNumber] : undefined;
  const primaryName = primaryTrain ? `${primaryTrain.name} (${primaryTrain.trainNumber})` : primary?.trainNumber;

  return (
    <div className="space-y-4 rounded-2xl border border-hairline bg-surface p-4 text-ink">
      <h2 className="text-base font-bold text-ink">{t("plan.title")}</h2>
      {!primary ? (
        <p className="text-sm text-muted">{emptyLabel}</p>
      ) : (
        <>
          <div className="space-y-1 text-sm">
            <div className="font-bold text-ink">{primaryName}</div>
            <div className="flex flex-wrap gap-2 text-xs text-muted">
              <span>{t(`class.${primary.classCode}`)}</span>
              <span>•</span>
              <span>{slots.date.label}</span>
              <span>•</span>
              <span>{passengerLabel}</span>
            </div>
          </div>

          {backups.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-muted">{t("plan.backups")}</h3>
              <ul className="space-y-1 text-xs">
                {backups.map((b) => {
                  const bTrain = trains[b.trainNumber];
                  return (
                    <li key={b.resultId || b.trainNumber} className="flex items-center justify-between text-ink">
                      <span>{bTrain ? `${bTrain.name} (${b.trainNumber})` : b.trainNumber}</span>
                      <span className="text-muted">{t(`class.${b.classCode}`)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {window && <div className="text-xs font-medium text-ink">{windowText}</div>}

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={`inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 font-medium ${aadhaarVerified ? "text-clear" : "text-caution"}`}>
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {aadhaarVerified ? "Aadhaar verified" : "Aadhaar needed"}
            </span>
            <span className={`inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 font-medium ${walletOk ? "text-clear" : "text-caution"}`}>
              <Wallet className="size-3.5" aria-hidden="true" />
              {walletOk ? "Wallet ready" : "Wallet check pending"}
            </span>
          </div>

          <Button tone="race" disabled={disabled || saving} onClick={onSaveArm} className="w-full">
            {saving ? "Saving…" : t("plan.saveArm")}
          </Button>

          <p className="text-xs text-muted">{t("disclaimer")}</p>
        </>
      )}
    </div>
  );
}