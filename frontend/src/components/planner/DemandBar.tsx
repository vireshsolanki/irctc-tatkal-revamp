import { useT } from "@/i18n/use-t";

export interface DemandBarProps {
  planned: number;
  seats: number;
}

export function DemandBar({ planned, seats }: DemandBarProps) {
  const t = useT();

  const isOversubscribed = planned > seats;
  const pct = seats > 0 ? Math.min(100, Math.round((planned / seats) * 100)) : 0;

  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted">{t("card.demand", { planned, seats })}</span>
        {isOversubscribed && (
          <span className="font-medium text-held">{t("card.oversubscribed")}</span>
        )}
      </div>
      <div
        role="meter"
        aria-valuenow={planned}
        aria-valuemin={0}
        aria-valuemax={seats}
        className="h-1.5 w-full overflow-hidden rounded-full bg-hairline"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out-quint ${isOversubscribed ? "bg-held" : "bg-rail"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
