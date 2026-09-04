"use client";

import { Button } from "../Button";
import { useT } from "@/i18n/use-t";
import type { Slots } from "@/agent/schemas";

export interface ReadBackBarProps {
  slots: Slots;
  onSearch?: () => void;
  onChange?: () => void;
}

export function ReadBackBar({ slots, onSearch, onChange }: ReadBackBarProps) {
  const t = useT();

  const from = slots.from?.code || slots.from?.query || "";
  const to = slots.to?.code || slots.to?.query || "";
  const classLabel = slots.classCode ? t(`class.${slots.classCode}`) : "";
  const passengers =
    slots.passengers === 1
      ? t("common.passengers.one", { count: 1 })
      : t("common.passengers.many", { count: slots.passengers });

  // The template already says "tomorrow"; the date chip label repeats that word
  // ("Tomorrow · Sat 5 Sep"), so drop the duplicate before interpolating.
  const shortDate = slots.date.label.replace(/^Tomorrow\s*·\s*/i, "");

  const promptText = t("readback.prompt", {
    from,
    to,
    date: shortDate,
    classLabel,
    passengers,
  });

  const searchLabel = t("common.search") !== "common.search" ? t("common.search") : "Search";
  const changeLabel = t("common.change") !== "common.change" ? t("common.change") : "Change";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline bg-surface p-4">
      <p className="text-sm font-medium text-ink">{promptText}</p>
      <div className="flex items-center gap-2">
        <Button tone="primary" onClick={onSearch}>
          {searchLabel}
        </Button>
        <Button tone="secondary" onClick={onChange}>
          {changeLabel}
        </Button>
      </div>
    </div>
  );
}
