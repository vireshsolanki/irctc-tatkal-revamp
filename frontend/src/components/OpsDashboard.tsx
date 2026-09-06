"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { AppHeader } from "./brand/AppHeader";
import { BerthCalendar } from "./BerthCalendar";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { FreshnessLabel } from "./FreshnessLabel";
import { SectionHeader } from "./landing/SectionHeader";
import { Reveal } from "./motion/Reveal";
import { OpsMetricsBoard } from "./OpsMetricsBoard";
import { Skeleton } from "./Skeleton";
import { AgentTile } from "./ops/AgentTile";
import { DemandBoard } from "./ops/DemandBoard";
import { RaceDrill } from "./ops/RaceDrill";
import { fetchFragmentation, fetchOpsDashboard } from "@/lib/contract";
import type { OpsShard } from "@/lib/contract";
import { useServerClock } from "@/lib/session";

export function OpsDashboard({ initialEpoch, frozenNow }: { initialEpoch: number; frozenNow?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const nowEpoch = useServerClock(initialEpoch, frozenNow);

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

  if (dashboardQuery.isLoading) {
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        <AppHeader epoch={nowEpoch} subtitle="Race ops" />
        <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
          <div className="space-y-6">
            <SectionHeader compact eyebrow="Race ops" title="Tonight's window" />
            <Skeleton className="h-11 w-full max-w-md rounded-control" />
            <Skeleton className="h-64 w-full rounded-card" />
            <Skeleton className="h-72 w-full rounded-card" />
          </div>
        </div>
      </main>
    );
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    const message = dashboardQuery.error instanceof Error ? dashboardQuery.error.message : "The ops feed could not be loaded.";
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        <AppHeader epoch={nowEpoch} subtitle="Race ops" />
        <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
          <div className="space-y-6">
            <SectionHeader compact eyebrow="Race ops" title="Tonight's window" />
            <div className="rounded-card border border-hairline bg-surface p-8 text-center shadow-level-1">
              <h2 className="text-xl font-extrabold text-ink">{message}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">Try again when your connection is ready.</p>
              <Button tone="primary" className="mt-5" onClick={() => dashboardQuery.refetch()}>Try again</Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const dashboard = dashboardQuery.data;
  const fragmentationMessage = fragmentationQuery.error instanceof Error ? fragmentationQuery.error.message : "The fragmentation map could not be loaded.";

  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas">
      <AppHeader
        epoch={nowEpoch}
        subtitle="Race ops"
        rightSlot={<FreshnessLabel generatedAt={dashboard.generatedAt} />}
      />
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="space-y-6">
          <SectionHeader compact eyebrow="Race ops" title="Tonight's window" />
          <Reveal delay={0} as="div">
            <RaceDrill />
          </Reveal>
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
          <Reveal delay={0} as="div">
            <OpsMetricsBoard metrics={dashboard.metrics} ledger={dashboard.reconciliation.entries} />
          </Reveal>
          <Reveal delay={0.05} as="div">
            <section className="space-y-3">
              <h2 className="text-base font-semibold text-ink">Planner</h2>
              <AgentTile initialEpoch={initialEpoch} />
            </section>
          </Reveal>
          <Reveal delay={0.1} as="div">
            <section className="space-y-3">
              <h2 className="text-base font-semibold text-ink">Demand for tomorrow</h2>
              <DemandBoard initialEpoch={initialEpoch} />
            </section>
          </Reveal>
          {fragmentationQuery.isLoading && <Skeleton className="h-72 w-full rounded-card" />}
          {fragmentationQuery.isError && (
            <div className="rounded-card border border-hairline bg-surface p-6 shadow-level-1">
              <p className="font-bold text-held">{fragmentationMessage}</p>
              <Button tone="primary" className="mt-3" onClick={() => fragmentationQuery.refetch()}>Try again</Button>
            </div>
          )}
          {fragmentationQuery.data && (
            <Reveal delay={0.15} as="div">
              <BerthCalendar data={fragmentationQuery.data} />
            </Reveal>
          )}
        </div>
      </div>
    </main>
  );
}
