"use client";

import { Lock } from "lucide-react";
import { useT } from "@/i18n/use-t";
import type { Slots } from "@/agent/schemas";

export interface SlotChipsProps {
  slots: Slots;
  onEdit?: (slot: "from" | "to" | "classCode" | "passengers") => void;
}

export function SlotChips({ slots, onEdit }: SlotChipsProps) {
  const t = useT();

  const isFromMissing = slots.missing.includes("from");
  const isToMissing = slots.missing.includes("to");
  const isClassMissing = slots.missing.includes("classCode");

  const fromVal = slots.from?.code || slots.from?.query;
  const toVal = slots.to?.code || slots.to?.query;
  const classVal = slots.classCode ? t(`class.${slots.classCode}`) : undefined;
  const passengerVal =
    slots.passengers === 1
      ? t("common.passengers.one", { count: 1 })
      : t("common.passengers.many", { count: slots.passengers });

  const renderChip = (
    labelKey: string,
    value: string | undefined,
    isMissing: boolean,
    slotKey?: "from" | "to" | "classCode" | "passengers",
  ) => {
    if (isMissing) {
      return (
        <button
          key={labelKey}
          type="button"
          onClick={() => slotKey && onEdit?.(slotKey)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-current bg-surface px-4 py-2 text-xs font-medium text-caution focus-visible:outline-2 focus-visible:outline-saffron"
        >
          <span className="text-muted">{t(`chips.${labelKey}`)}</span>
          <span>{t("chips.missing")}</span>
        </button>
      );
    }

    if (slotKey) {
      return (
        <button
          key={labelKey}
          type="button"
          onClick={() => onEdit?.(slotKey)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-hairline bg-surface px-4 py-2 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-saffron"
        >
          <span className="text-muted">{t(`chips.${labelKey}`)}</span>
          <span>{value}</span>
        </button>
      );
    }

    return (
      <span
        key={labelKey}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-hairline bg-surface px-4 py-2 text-xs font-medium text-ink"
      >
        <span className="text-muted">{t(`chips.${labelKey}`)}</span>
        <span>{value}</span>
      </span>
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {renderChip("from", fromVal, isFromMissing, "from")}
      {renderChip("to", toVal, isToMissing, "to")}

      <span
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-hairline bg-surface px-4 py-2 text-xs font-medium text-ink"
        aria-label="Locked to tomorrow"
      >
        <span className="text-muted">{t("chips.date")}</span>
        <span>{slots.date.label}</span>
        <Lock className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
      </span>

      {renderChip("class", classVal, isClassMissing, "classCode")}
      {renderChip("passengers", passengerVal, false, "passengers")}
      {renderChip("quota", "Tatkal", false)}
    </div>
  );
}
