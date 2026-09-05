"use client";

import type { AvailabilityDay } from "@/lib/contract";

const stateColor = {
  AVL: "bg-clear text-clear",
  RAC: "bg-caution text-caution",
  WL: "bg-held text-held",
  CLOSED: "bg-muted text-muted",
};

export function SignalStrip({
  days,
  selectedDate,
  onSelect,
}: {
  days: AvailabilityDay[];
  selectedDate: string;
  onSelect: (date: string) => void;
}) {
  return (
    <div className="flex snap-x snap-mandatory overflow-x-auto rounded-card border border-hairline bg-surface shadow-level-1 [scrollbar-width:none]">
      {days.map((day) => {
        const selected = day.date === selectedDate;
        return (
          <button
            key={day.date}
            onClick={() => onSelect(day.date)}
            className={`relative min-h-24 min-w-28 flex-1 snap-start border-r border-hairline px-4 py-3 text-left transition-colors duration-150 ease-out-quint last:border-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron ${
              selected ? "bg-rail text-chrome" : "text-ink hover:bg-canvas"
            }`}
          >
            <span className={`block text-xs font-medium ${selected ? "text-chrome-muted" : "text-muted"}`}>
              {new Date(`${day.date}T00:00:00`).toLocaleDateString("en-IN", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}
            </span>
            <strong
              className={`mt-1 block text-base font-bold tabular-nums ${
                selected ? "text-chrome" : stateColor[day.state].split(" ")[1]
              }`}
            >
              {day.value}
            </strong>
            <span className={`absolute inset-x-0 bottom-0 h-[3px] ${stateColor[day.state].split(" ")[0]}`} />
          </button>
        );
      })}
    </div>
  );
}

