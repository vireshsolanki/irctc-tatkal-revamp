"use client";

import { Lock } from "lucide-react";
import { Chip } from "../Chip";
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

  const fromVal = slots.from?.code || slots.from?.query;
  const toVal = slots.to?.code || slots.to?.query;
  const classVal = slots.classCode ? t(`class.${slots.classCode}`) : t("card.anyClass");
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
          className="relative inline-flex min-h-11 items-center gap-1.5 rounded-full border border-current bg-surface px-3.5 text-xs font-medium text-caution transition-[background-color,border-color,color,box-shadow] duration-150 ease-out-quint focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron sm:min-h-0 sm:h-9"
        >
          <span className="text-muted">{t(`chips.${labelKey}`)}</span>
          <span>{t("chips.missing")}</span>
        </button>
      );
    }

    if (slotKey) {
      return (
        <Chip
          key={labelKey}
          type="button"
          selected={false}
          onClick={() => onEdit?.(slotKey)}
          className="gap-1.5 text-xs"
        >
          <span className="text-muted">{t(`chips.${labelKey}`)}</span>
          <span>{value}</span>
        </Chip>
      );
    }

    return (
      <span
        key={labelKey}
        className="relative inline-flex min-h-11 items-center gap-1.5 rounded-full border border-hairline bg-surface px-3.5 text-xs font-medium text-ink sm:min-h-0 sm:h-9"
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
        className="relative inline-flex min-h-11 items-center gap-1.5 rounded-full border border-hairline bg-surface px-3.5 text-xs font-medium text-ink sm:min-h-0 sm:h-9"
        aria-label="Locked to tomorrow"
      >
        <span className="text-muted">{t("chips.date")}</span>
        <span>{slots.date.label}</span>
        <Lock className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
      </span>

      {renderChip("class", classVal, false, "classCode")}
      {renderChip("passengers", passengerVal, false, "passengers")}
      {renderChip("quota", "Tatkal", false)}
    </div>
  );
}
