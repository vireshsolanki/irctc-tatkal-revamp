"use client";

import type { Train } from "@/lib/contract";

interface PlanSetupPickersProps {
  trains: Train[];
  trainId: string;
  classCode: string;
  date: string;
  onTrain: (id: string) => void;
  onClass: (code: string) => void;
  onDate: (date: string) => void;
}

function formatDay(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export function PlanSetupPickers({ trains, trainId, classCode, date, onTrain, onClass, onDate }: PlanSetupPickersProps) {
  const train = trains.find((item) => item.id === trainId) ?? trains[0];
  const activeClass = train?.classes.find((item) => item.code === classCode) ?? train?.classes[0];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold text-muted">Train</p>
        <div className="mt-2 space-y-2">
          {trains.map((item) => {
            const selected = item.id === train?.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onTrain(item.id)}
                className={`flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-control border border-hairline px-4 py-3 text-left text-sm transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron ${selected ? "bg-rail text-chrome" : "bg-canvas text-ink hover:bg-surface"}`}
              >
                <span className="font-bold">{item.name} · {item.number}</span>
                <span className={`tabular-nums ${selected ? "text-chrome-muted" : "text-muted"}`}>
                  {item.departure} → {item.arrival} · {item.duration}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {train && (
        <div>
          <p className="text-xs font-bold text-muted">Class</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {train.classes.map((item) => {
              const selected = item.code === activeClass?.code;
              const firstOpenDay = item.availability.find((entry) => entry.state !== "CLOSED");
              return (
                <button
                  key={item.code}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onClass(item.code)}
                  className={`min-h-11 rounded-full border border-hairline px-4 text-sm font-bold transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron ${selected ? "bg-rail text-chrome" : "bg-canvas text-ink hover:bg-surface"}`}
                >
                  {item.label}
                  {firstOpenDay ? ` · ${firstOpenDay.value}${firstOpenDay.confirmChance !== null ? ` · ${firstOpenDay.confirmChance}%` : ""}` : ""}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activeClass && (
        <div>
          <p className="text-xs font-bold text-muted">Date</p>
          <div className="mt-2 flex snap-x snap-mandatory gap-2 overflow-x-auto rounded-control border border-hairline bg-canvas p-2">
            {activeClass.availability.map((entry) => {
              const closed = entry.state === "CLOSED";
              const selected = entry.date === date;
              return (
                <button
                  key={entry.date}
                  type="button"
                  disabled={closed}
                  aria-pressed={selected}
                  onClick={() => onDate(entry.date)}
                  className={`min-h-14 min-w-24 flex-1 snap-start rounded-control border border-hairline px-3 py-2 text-left text-xs transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron ${selected ? "bg-rail text-chrome" : "bg-surface text-ink hover:bg-canvas"}`}
                >
                  <span className={selected ? "block text-chrome-muted" : "block text-muted"}>{formatDay(entry.date)}</span>
                  <span className="mt-1 block font-bold tabular-nums">{entry.value}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
