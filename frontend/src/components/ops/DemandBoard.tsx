"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "../Button";
import { Skeleton } from "../Skeleton";
import { journeyDate } from "@/agent/journey-date";
import { fetchTrainResults } from "@/lib/contract";
import type { DemandSummary } from "@/lib/contract";

export function DemandBoard({ initialEpoch }: { initialEpoch: number }) {
  const date = journeyDate(initialEpoch);

  const query = useQuery({
    queryKey: ["demand-board", date],
    queryFn: () =>
      fetchTrainResults(
        new URLSearchParams({ days: "1", date, limit: "50", sort: "best" })
      ),
    refetchInterval: 30_000,
    retry: 1,
  });

  if (query.isLoading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  if (query.isError) {
    const message =
      query.error instanceof Error
        ? query.error.message
        : "Availability could not be loaded.";
    return (
      <div className="rounded-2xl bg-surface p-8 text-center shadow-[var(--shadow-surface)]">
        <h2 className="text-xl font-extrabold text-ink">{message}</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Try again when your connection is ready.
        </p>
        <Button className="mt-5" onClick={() => query.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const rows = (query.data?.trains ?? [])
    .filter((t): t is typeof t & { demand: DemandSummary } => Boolean(t.demand))
    .sort((a, b) => {
      const ratioA =
        a.demand.seats > 0
          ? a.demand.planned / a.demand.seats
          : a.demand.planned > 0
            ? Infinity
            : 0;
      const ratioB =
        b.demand.seats > 0
          ? b.demand.planned / b.demand.seats
          : b.demand.planned > 0
            ? Infinity
            : 0;
      return ratioB - ratioA;
    })
    .slice(0, 10);

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl bg-surface p-8 text-center shadow-[var(--shadow-surface)]">
        <p className="text-sm font-medium text-muted">
          No plans saved for tomorrow yet
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-surface)]">
      <div className="divide-y divide-hairline">
        {rows.map((train) => {
          const isOversubscribed = train.demand.planned > train.demand.seats;
          const pct =
            train.demand.seats > 0
              ? Math.min(
                  100,
                  Math.round((train.demand.planned / train.demand.seats) * 100)
                )
              : 100;

          return (
            <div key={train.id || train.number} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-board px-2 font-semibold text-ink">
                    {train.number}
                  </span>
                  <span className="font-bold text-ink">{train.name}</span>
                  {(train.fromCode || train.toCode) && (
                    <span className="text-xs text-muted">
                      {train.fromCode} → {train.toCode}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs sm:text-sm">
                  <span className="text-muted">
                    Planned{" "}
                    <strong className="font-semibold text-ink tabular-nums">
                      {train.demand.planned}
                    </strong>
                  </span>
                  <span className="text-muted">
                    Seats{" "}
                    <strong className="font-semibold text-ink tabular-nums">
                      {train.demand.seats}
                    </strong>
                  </span>
                  {isOversubscribed && (
                    <span className="font-bold text-held">Oversubscribed</span>
                  )}
                </div>
              </div>
              <div className="mt-3 h-[6px] w-full overflow-hidden rounded-full bg-hairline">
                <div
                  className={`h-full rounded-full ${
                    isOversubscribed ? "bg-held" : "bg-rail"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
