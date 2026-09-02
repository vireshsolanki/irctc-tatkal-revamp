"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { BerthCalendar } from "./BerthCalendar";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { FreshnessLabel } from "./FreshnessLabel";
import { OpsMetricsBoard } from "./OpsMetricsBoard";
import { Skeleton } from "./Skeleton";
import { AgentTile } from "./ops/AgentTile";
import { DemandBoard } from "./ops/DemandBoard";
import { fetchFragmentation, fetchOpsDashboard } from "@/lib/contract";
import type { OpsShard } from "@/lib/contract";

export function OpsDashboard({ initialEpoch, frozenNow }: { initialEpoch: number; frozenNow?: string }) {
  const router = useRouter();
  const params = useSearchParams();

  const dashboardQuery = useQuery({
    queryKey: ["ops-dashboard"],
    queryFn: () => fetchOpsDashboard(params.toString()),
    refetchInterval: frozenNow ? false : 5000,
  });

  const firstShard = dashboardQuery.data?.shards[0];
  const train = params.get("train") ?? firstShard?.trainNumber ?? "";
  const klass = params.get("class") ?? firstShard?.classCode ?? "";
  const date = params.get("date") ?? firstShard?.journeyDate ?? "";

  const fragmentationQuery = useQuery({
    queryKey: ["ops-fragmentation", train, klass, date],
    queryFn: () => fetchFragmentation(train, klass, date, params.toString()),
    enabled: Boolean(train && klass && date),
  });

  const setShard = (shard: OpsShard) => {
    const next = new URLSearchParams(params);
    next.set("train", shard.trainNumber);
    next.set("class", shard.classCode);
    next.set("date", shard.journeyDate);
    router.replace(`/ops?${next}`);
  };

  const header = (
    <header className="bg-rail text-chrome">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <div className="flex items-center gap-3">
          <button aria-label="Back to home" onClick={() => router.push("/")} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-chrome-muted transition hover:bg-chrome/10">
            <ChevronLeft size={22} />
          </button>
          <div>
            <p className="text-sm font-bold tracking-wide">Platform <span className="text-board">10</span></p>
            <p className="text-xs text-chrome-muted">Race ops</p>
          </div>
        </div>
        {dashboardQuery.data && <FreshnessLabel generatedAt={dashboardQuery.data.generatedAt} />}
      </div>
    </header>
  );

  if (dashboardQuery.isLoading) {
    return (
      <main data-epoch={initialEpoch} className="min-h-[100dvh] bg-canvas">
        {header}
        <div className="mx-auto max-w-6xl space-y-5 px-5 py-8 sm:px-8">
          <Skeleton className="h-11 w-full max-w-md" />
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      </main>
    );
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    const message = dashboardQuery.error instanceof Error ? dashboardQuery.error.message : "The ops feed could not be loaded.";
    return (
      <main data-ready="true" data-epoch={initialEpoch} className="min-h-[100dvh] bg-canvas">
        {header}
        <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
          <div className="rounded-2xl bg-surface p-8 text-center shadow-[var(--shadow-surface)]">
            <h2 className="text-xl font-extrabold text-ink">{message}</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Try again when your connection is ready.</p>
            <Button className="mt-5" onClick={() => dashboardQuery.refetch()}>Try again</Button>
          </div>
        </div>
      </main>
    );
  }

  const dashboard = dashboardQuery.data;
  const fragmentationMessage = fragmentationQuery.error instanceof Error ? fragmentationQuery.error.message : "The fragmentation map could not be loaded.";

  return (
    <main data-ready="true" data-epoch={initialEpoch} className="min-h-[100dvh] bg-canvas">
      {header}
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 sm:px-8">
        <div className="flex flex-wrap items-center gap-2">
          {dashboard.shards.map((shard) => (
            <Chip
              key={shard.key}
              selected={shard.trainNumber === train && shard.classCode === klass && shard.journeyDate === date}
              onClick={() => setShard(shard)}
            >
              {shard.trainNumber} · {shard.classCode} · {shard.journeyDate}
            </Chip>
          ))}
        </div>
        <OpsMetricsBoard metrics={dashboard.metrics} ledger={dashboard.reconciliation.entries} />
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-ink">Planner</h2>
          <AgentTile initialEpoch={initialEpoch} />
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-ink">Demand for tomorrow</h2>
          <DemandBoard initialEpoch={initialEpoch} />
        </section>
        {fragmentationQuery.isLoading && <Skeleton className="h-72 w-full rounded-2xl" />}
        {fragmentationQuery.isError && (
          <div className="rounded-2xl bg-surface p-6 shadow-[var(--shadow-surface)]">
            <p className="font-bold text-held">{fragmentationMessage}</p>
            <Button className="mt-3" onClick={() => fragmentationQuery.refetch()}>Try again</Button>
          </div>
        )}
        {fragmentationQuery.data && <BerthCalendar data={fragmentationQuery.data} />}
      </div>
    </main>
  );
}
