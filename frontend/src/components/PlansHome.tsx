"use client";

import { useQuery } from "@tanstack/react-query";
import { motion, type Variants } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Button } from "./Button";
import { Clock } from "./Clock";
import { LoginMenu } from "./LoginMenu";
import { PlanCard } from "./PlanCard";
import { Skeleton } from "./Skeleton";
import { apiBase, fetchTrains, findTrain } from "@/lib/contract";
import { usePlansStore } from "@/lib/plans";
import { useServerClock } from "@/lib/session";
import { isTatkalDemo, withTatkalDemo } from "@/lib/tatkal";

const listVariants: Variants = { hidden: {}, visible: { transition: { staggerChildren: 0.08 } } };
const itemVariants: Variants = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 100, damping: 20 } } };

export function PlansHome({ initialEpoch, frozenNow }: { initialEpoch: number; frozenNow?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const demoMode = !apiBase || isTatkalDemo(searchParams);
  const nowEpoch = useServerClock(initialEpoch, frozenNow);
  const plans = usePlansStore((state) => state.plans);
  const hydrateSeed = usePlansStore((state) => state.hydrateSeed);
  const forcedEmpty = searchParams.get("state") === "empty";

  useEffect(() => {
    if (!forcedEmpty) hydrateSeed(demoMode);
  }, [demoMode, hydrateSeed, forcedEmpty]);

  const trainsQuery = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrains() });

  const openPlan = (planId: string) => router.push(withTatkalDemo(`/race/${planId}`, searchParams));
  const goToNewPlan = () => router.push(withTatkalDemo("/plan/new", searchParams));

  const header = (
    <header className="bg-rail text-chrome">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <div>
          <p className="text-sm font-bold tracking-wide">
            Platform <span className="text-board">10</span>
          </p>
          <p className="text-xs text-chrome-muted">Your scheduled Tatkal plans</p>
        </div>
        <div className="flex items-center gap-2">
          <Clock epoch={nowEpoch} />
          <LoginMenu />
        </div>
      </div>
    </header>
  );

  if (trainsQuery.isLoading) {
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        {header}
        <div className="mx-auto max-w-3xl space-y-4 px-5 py-8 sm:px-8">
          <Skeleton className="h-11 w-40" />
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-2xl" />
        </div>
      </main>
    );
  }

  if (trainsQuery.isError || !trainsQuery.data) {
    const message = trainsQuery.error instanceof Error ? trainsQuery.error.message : "Trains could not be loaded.";
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        {header}
        <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
          <div className="rounded-2xl bg-surface p-8 text-center shadow-[var(--shadow-surface)]">
            <h2 className="text-xl font-extrabold text-ink">{message}</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Try again when your connection is ready.</p>
            <Button tone="primary" className="mt-5" onClick={() => trainsQuery.refetch()}>Try again</Button>
          </div>
        </div>
      </main>
    );
  }

  const trains = trainsQuery.data.trains;

  if (forcedEmpty || plans.length === 0) {
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        {header}
        <div className="mx-auto max-w-2xl px-5 py-10 sm:px-8">
          <div className="rounded-2xl bg-surface p-8 text-center shadow-[var(--shadow-surface)]">
            <h1 className="text-xl font-extrabold text-ink">No plans yet</h1>
            <p className="mt-2 text-sm leading-6 text-muted">Set up a Tatkal plan and we&apos;ll have it ready to race the moment booking opens.</p>
            <Button tone="primary" className="mt-5" onClick={goToNewPlan}>Create your first plan</Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas">
      {header}
      <div className="mx-auto max-w-2xl space-y-4 px-5 py-8 sm:px-8">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-xl font-extrabold">Your plans</h1>
          <Button tone="secondary" className="min-h-11" onClick={goToNewPlan}>
            + New plan
          </Button>
        </div>

        <motion.ul className="space-y-4" variants={listVariants} initial={false} animate="visible">
          {plans.map((plan) => (
            <motion.li key={plan.id} variants={itemVariants}>
              <PlanCard plan={plan} train={findTrain(trains, plan.trainId)} nowEpoch={nowEpoch} onOpen={openPlan} />
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </main>
  );
}
