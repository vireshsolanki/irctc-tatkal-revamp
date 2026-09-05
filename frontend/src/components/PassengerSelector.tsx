"use client";

import { Minus, Plus, Users } from "lucide-react";
import { useT } from "@/i18n/use-t";

export interface PassengerSelectorProps {
  count: number;
  onCountChange: (count: number) => void;
  disabled?: boolean;
  labels?: { group?: string; add?: string; remove?: string };
}

export function PassengerSelector({ count, onCountChange, disabled = false, labels }: PassengerSelectorProps) {
  const t = useT();
  const safeCount = Math.min(4, Math.max(1, count));
  const passengerLabel = t(safeCount === 1 ? "common.passengers.one" : "common.passengers.many", { count: safeCount });
  const update = (next: number) => onCountChange(Math.min(4, Math.max(1, next)));

  return (
    <div role="group" aria-label={labels?.group} className="ml-auto flex min-h-11 items-center rounded-full bg-canvas text-sm font-semibold text-ink">
      <span className="flex items-center gap-2 px-3"><Users size={17} aria-hidden="true" />{passengerLabel}</span>
      <button type="button" onClick={() => update(safeCount - 1)} disabled={disabled || safeCount === 1}
        aria-label={labels?.remove} className="flex min-h-11 min-w-11 items-center justify-center text-muted disabled:cursor-not-allowed disabled:text-disabled-ash">
        <Minus size={16} aria-hidden="true" />
      </button>
      <button type="button" onClick={() => update(safeCount + 1)} disabled={disabled || safeCount === 4}
        aria-label={labels?.add} className="flex min-h-11 min-w-11 items-center justify-center text-ink disabled:cursor-not-allowed disabled:text-disabled-ash">
        <Plus size={17} aria-hidden="true" />
      </button>
    </div>
  );
}
