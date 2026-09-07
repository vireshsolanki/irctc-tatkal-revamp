"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppHeader } from "./brand/AppHeader";
import { Button } from "./Button";
import { FreshnessLabel } from "./FreshnessLabel";
import { SectionHeader } from "./landing/SectionHeader";
import { Reveal } from "./motion/Reveal";
import { InventoryDetails } from "./ops/InventoryDetails";
import { LiveSystemStrip } from "./ops/LiveSystemStrip";
import { RaceConsole } from "./ops/RaceConsole";
import { Skeleton } from "./Skeleton";
import { fetchFragmentation, fetchOpsDashboard, type OpsShard } from "@/lib/contract";
import { DRILL_SHARD, drillDate } from "@/lib/drill";
import { useServerClock } from "@/lib/session";

export function OpsDashboard({ initialEpoch, frozenNow }: { initialEpoch: number; frozenNow?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const nowEpoch = useServerClock(initialEpoch, frozenNow);
  const [running, setRunning] = useState(false);

  const dashboardQuery = useQuery({
    queryKey: ["ops-dashboard"],
    queryFn: () => fetchOpsDashboard(params.toString()),
    refetchInterval: frozenNow ? false : running ? 1000 : 5000,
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
        <AppHeader epoch={nowEpoch} subtitle="Race console" />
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
    const message =
      dashboardQuery.error instanceof Error ? dashboardQuery.error.message : "The ops feed could not be loaded.";
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        <AppHeader epoch={nowEpoch} subtitle="Race console" />
        <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
          <div className="space-y-6">
            <SectionHeader compact eyebrow="Race ops" title="Tonight's window" />
            <div className="rounded-card border border-hairline bg-surface p-8 text-center shadow-level-1">
              <h2 className="text-xl font-extrabold text-ink">{message}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">Try again when your connection is ready.</p>
              <Button tone="primary" className="mt-5" onClick={() => dashboardQuery.refetch()}>
                Try again
              </Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const dashboard = dashboardQuery.data;
  const fragmentationMessage =
    fragmentationQuery.error instanceof Error
      ? fragmentationQuery.error.message
      : "The fragmentation map could not be loaded.";

  const targetDrillDate = drillDate();
  const drillShard = dashboard.shards.find(
    (s) =>
      s.trainNumber === DRILL_SHARD.trainId &&
      s.classCode === DRILL_SHARD.classCode &&
      s.journeyDate === targetDrillDate,
  );
  // Only the drill shard's own berth count is meaningful here; before the shard
  // is first touched it is absent and the console falls back to the SL coach (70).
  const selectedShardBerths = drillShard?.berths;

  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas">
      <AppHeader
        epoch={nowEpoch}
        subtitle="Race console"
        rightSlot={<FreshnessLabel generatedAt={dashboard.generatedAt} />}
      />
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="space-y-6">
          <SectionHeader compact eyebrow="Race ops" title="Tonight's window" />
          <Reveal delay={0} as="div">
            <RaceConsole onRunningChange={setRunning} berths={selectedShardBerths} occupiedLegs={drillShard?.occupiedLegs} />
          </Reveal>
          <Reveal delay={0.05} as="div">
            <LiveSystemStrip metrics={dashboard.metrics} generatedAt={dashboard.generatedAt} />
          </Reveal>
          <Reveal delay={0.1} as="div">
            <InventoryDetails
              shards={dashboard.shards}
              selected={{ train, klass, date }}
              onSelect={setShard}
              fragmentation={fragmentationQuery.data}
              fragmentationLoading={fragmentationQuery.isLoading}
              fragmentationError={fragmentationQuery.isError ? fragmentationMessage : null}
              fragmentationMessage={fragmentationMessage}
              metrics={dashboard.metrics}
              ledger={dashboard.reconciliation.entries}
              initialEpoch={initialEpoch}
            />
          </Reveal>
        </div>
      </div>
    </main>
  );
}
