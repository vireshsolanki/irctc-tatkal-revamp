import type { AvailabilityState, Train } from "@/lib/contract";

interface PlanHealthProps {
  train?: Train;
  classCode: string;
  date: string;
  /** badge = compact (PlanCard); strip = wide (race "before") */
  variant?: "badge" | "strip";
}

function toneClass(state: AvailabilityState): string {
  if (state === "AVL" || state === "RAC") return "bg-clear/10 text-clear";
  if (state === "WL") return "bg-caution/10 text-caution";
  return "bg-muted/10 text-muted";
}

const DEGRADED_HINT = "Filling — compare alternatives";

export function PlanHealth({ train, classCode, date, variant = "badge" }: PlanHealthProps) {
  if (!train) {
    return (
      <div
        role="status"
        className={
          variant === "strip"
            ? "flex min-h-11 w-full animate-pulse items-center rounded-xl bg-canvas px-4 py-3"
            : "inline-flex min-h-7 animate-pulse items-center rounded-full bg-canvas px-3 py-1.5"
        }
      >
        <span className="text-sm font-medium text-muted">Checking availability</span>
      </div>
    );
  }

  const cls = train.classes.find((item) => item.code === classCode);
  const day = cls?.availability.find((item) => item.date === date);
  const state: AvailabilityState = day?.state ?? "CLOSED";
  const value = day?.value ?? "Not open";
  const confirmChance = day?.confirmChance ?? null;
  const tone = toneClass(state);
  const label = confirmChance !== null ? `${value} · ${confirmChance}% likely` : value;
  const degraded = state === "WL" || (confirmChance !== null && confirmChance < 70);

  if (variant === "badge") {
    return (
      <span className={`inline-flex min-h-7 items-center rounded-full px-3 py-1.5 text-sm font-bold tabular-nums ${tone}`}>
        {label}
      </span>
    );
  }

  return (
    <div className={`w-full rounded-xl px-4 py-3 ${tone}`}>
      <p className="text-sm font-bold tabular-nums">{label}</p>
      {degraded && <p className="mt-1 text-xs font-medium">{DEGRADED_HINT}</p>}
    </div>
  );
}
