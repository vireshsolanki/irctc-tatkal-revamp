"use client";

import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { AppHeader } from "@/components/brand/AppHeader";
import { Button } from "./Button";
import { SectionHeader } from "./landing/SectionHeader";
import { PlanCard } from "./PlanCard";
import { Skeleton } from "./Skeleton";
import { trains as fixtureTrains } from "@/fixtures/trains";
import { apiBase, fetchTrains, findTrain } from "@/lib/contract";


import { cardEnter, createStagger } from "@/lib/motion";
import { usePlansStore } from "@/lib/plans";
import { useServerClock } from "@/lib/session";
import { isTatkalDemo, raceHref, withTatkalDemo } from "@/lib/tatkal";

const LIST_STAGGER = createStagger(0.06);

export function PlansHome({ initialEpoch, frozenNow }: { initialEpoch: number; frozenNow?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const demoMode = !apiBase || isTatkalDemo(searchParams);
  const nowEpoch = useServerClock(initialEpoch, frozenNow);
  const plans = usePlansStore((state) => state.plans);
  const hydrateSeed = usePlansStore((state) => state.hydrateSeed);
  const forcedEmpty = searchParams.get("state") === "empty";
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!forcedEmpty) hydrateSeed(demoMode);
  }, [demoMode, hydrateSeed, forcedEmpty]);

  const trainsQuery = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrains() });

  const openPlan = (planId: string) => router.push(withTatkalDemo(raceHref(planId), searchParams));
  const goToNewPlan = () => router.push(withTatkalDemo("/plan/new", searchParams));

  const planJourneyLink = (
    <Link
      href="/"
      className="inline-flex min-h-9 items-center rounded-control bg-saffron px-3.5 text-xs font-bold text-rail hover:bg-saffron-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-chrome"
    >
      Plan a journey
    </Link>
  );

  if (trainsQuery.isLoading) {
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        <AppHeader epoch={nowEpoch} rightSlot={planJourneyLink} />
        <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
          <div className="mx-auto max-w-2xl space-y-4">
            <Skeleton className="h-11 w-40 rounded-control" />
            <Skeleton className="h-40 w-full rounded-card" />
            <Skeleton className="h-40 w-full rounded-card" />
          </div>
        </div>
      </main>
    );
  }

  if (trainsQuery.isError || !trainsQuery.data) {
    const message = trainsQuery.error instanceof Error ? trainsQuery.error.message : "Trains could not be loaded.";
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        <AppHeader epoch={nowEpoch} rightSlot={planJourneyLink} />
        <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
          <div className="mx-auto max-w-2xl">
            <div className="rounded-card border border-hairline bg-surface p-8 text-center shadow-level-1">
              <h2 className="text-xl font-extrabold text-ink">{message}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">Try again when your connection is ready.</p>
              <Button tone="primary" className="mt-5" onClick={() => trainsQuery.refetch()}>
                Try again
              </Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const trains = trainsQuery.data.trains;

  if (forcedEmpty || plans.length === 0) {
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        <AppHeader epoch={nowEpoch} rightSlot={planJourneyLink} />
        <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
          <div className="mx-auto max-w-2xl">
            <SectionHeader
              compact
              eyebrow="Your plans"
              title="Ready for 10:00"
              lead="Armed plans fire the moment the Tatkal window opens."
            />
            <p className="mt-2 text-sm text-muted">Armed plans fire the moment the Tatkal window opens.</p>
            <div className="mt-6 rounded-card border border-hairline bg-surface p-8 text-center shadow-level-1">
              <h2 className="text-xl font-extrabold text-ink">No plans yet</h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                Set up a Tatkal plan and we&apos;ll have it ready to race the moment booking opens.
              </p>
              <Button tone="primary" className="mt-5" onClick={goToNewPlan}>
                Create your first plan
              </Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas text-ink">
      <AppHeader epoch={nowEpoch} rightSlot={planJourneyLink} />
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <SectionHeader
                compact
                eyebrow="Your plans"
                title="Ready for 10:00"
                lead="Armed plans fire the moment the Tatkal window opens."
              />
              <p className="mt-2 text-sm text-muted">Armed plans fire the moment the Tatkal window opens.</p>
            </div>
            <Button tone="secondary" size="sm" onClick={goToNewPlan} className="shrink-0 mb-1">
              + New plan
            </Button>
          </div>

          <motion.ul
            className="space-y-4"
            variants={LIST_STAGGER}
            initial={reduced ? false : "hidden"}
            animate="visible"
          >
            {plans.map((plan) => (
              <motion.li key={plan.id} variants={cardEnter}>
                <PlanCard
                  plan={plan}
                  train={findTrain(trains, plan.trainId) ?? findTrain(fixtureTrains, plan.trainId)}
                  nowEpoch={nowEpoch}
                  onOpen={openPlan}
                />
              </motion.li>
            ))}

          </motion.ul>
        </div>
      </div>
    </main>
  );
}

