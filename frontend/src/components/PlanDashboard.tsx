"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { AppHeader } from "./brand/AppHeader";
import { Button } from "./Button";
import { SectionHeader } from "./landing/SectionHeader";
import { Reveal } from "./motion/Reveal";
import { OutcomeTabs, type Outcome } from "./OutcomeTabs";
import { SearchForm } from "./SearchForm";
import { Skeleton } from "./Skeleton";
import { TrainRow } from "./TrainRow";
import { fetchTrains, findClass } from "@/lib/contract";
import type { Train } from "@/lib/contract";
import { savedPassengers } from "@/fixtures/trains";
import { usePlansStore } from "@/lib/plans";
import { useServerClock } from "@/lib/session";
import "./train-results.css";

const minFare = (train: Train) => Math.min(...train.classes.map((item) => item.fare));
const weekBest = (train: Train, classCode: string | null) =>
  Math.max(...findClass(train, classCode).availability.map((day) => day.confirmChance ?? -1));

type ResultsProps = {
  trains: Train[]; generatedAt: number; sort: Outcome; classCode: string | null; tatkalDate: string; nowEpoch: number;
  quota: string; from: string; to: string; onSort: (value: Outcome) => void;
  onClass: (code: string) => void; onCreate: (train: Train, resolvedClass: string, resolvedDate: string) => void;
  onModify: () => void;
};

function ResultsBody({ trains, generatedAt, sort, classCode, tatkalDate, nowEpoch, quota, from, to, onSort, onClass, onCreate, onModify }: ResultsProps) {
  const sorted = [...trains].sort(
    sort === "earliest"
      ? (a, b) => a.departure.localeCompare(b.departure)
      : sort === "cheapest"
        ? (a, b) => minFare(a) - minFare(b)
        : (a, b) => weekBest(b, classCode) - weekBest(a, classCode),
  );
  const outcomes = sorted.length
    ? {
        best: `~${Math.max(...sorted.map((train) => weekBest(train, classCode)))}%`,
        earliest: sorted.reduce((earliest, train) => (train.departure < earliest ? train.departure : earliest), sorted[0].departure),
        cheapest: `₹${Math.min(...sorted.map(minFare)).toLocaleString("en-IN")}`,
      }
    : {};

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted"><span className="font-bold text-ink">{from}</span> → <span className="font-bold text-ink">{to}</span> · {quota}</p>
        <button type="button" onClick={onModify} className="min-h-11 rounded-control px-2 text-sm font-bold text-ink underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron">Modify search</button>
      </div>
      <OutcomeTabs selected={sort} onChange={onSort} values={outcomes} />
      <div className="space-y-4">
        {sorted.map((train, index) => (
          <Reveal key={train.id} delay={index * 0.05} as="div">
            <TrainRow key={train.id} train={train} classCode={classCode} generatedAt={generatedAt} nowEpoch={nowEpoch} tatkalDate={tatkalDate} onClass={onClass} onCreate={onCreate} />
          </Reveal>
        ))}
      </div>
    </div>
  );
}

export function PlanDashboard({ initialEpoch, frozenNow }: { initialEpoch: number; frozenNow?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const nowEpoch = useServerClock(initialEpoch, frozenNow);
  const createPlan = usePlansStore((state) => state.createPlan);

  const from = params.get("from");
  const to = params.get("to");
  const isSearchMode = !from && !to;
  const quota = params.get("quota") ?? "Tatkal";
  const sort = (params.get("sort") ?? "best") as Outcome;
  const classCode = params.get("class");
  // Tatkal opens the day before departure — the bookable date is "tomorrow" unless ?date was set.
  const tatkalDate = params.get("date") ?? new Date(nowEpoch + 24 * 60 * 60 * 1000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

  const query = useQuery({
    queryKey: ["trains", from, to],
    queryFn: () => fetchTrains(new URLSearchParams({ from: from ?? "", to: to ?? "" })),
    enabled: !isSearchMode,
  });

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/plan/new?${next}`);
  };

  const handleCreate = (train: Train, resolvedClass: string, resolvedDate: string) => {
    const trainClass = findClass(train, resolvedClass);
    createPlan({
      trainId: train.id,
      classCode: trainClass.code,
      date: resolvedDate,
      passengerIds: savedPassengers.map((passenger) => passenger.id),
      paymentMethodId: "railwallet-primary",
      farePerPassenger: trainClass.fare,
    });
    router.push("/plans");
  };

  if (isSearchMode) {
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        <AppHeader epoch={nowEpoch} backHref="/" backLabel="Home" subtitle="Quick mode" />
        <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
          <div className="max-w-3xl">
            <SectionHeader compact eyebrow="Quick mode" title="Search and book" />
            <SearchForm />
          </div>
        </div>
      </main>
    );
  }

  if (query.isLoading) {
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        <AppHeader epoch={nowEpoch} backHref="/" backLabel="Home" subtitle="Quick mode" />
        <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
          <div className="max-w-3xl space-y-4">
            <SectionHeader compact eyebrow="Quick mode" title="Search and book" />
            <Skeleton className="h-16 w-full rounded-card" />
            <Skeleton className="h-64 w-full rounded-card" />
            <Skeleton className="h-64 w-full rounded-card" />
          </div>
        </div>
      </main>
    );
  }

  if (query.isError || !query.data) {
    const message = query.error instanceof Error ? query.error.message : "Availability could not be loaded.";
    return (
      <main data-ready="true" className="min-h-[100dvh] bg-canvas">
        <AppHeader epoch={nowEpoch} backHref="/" backLabel="Home" subtitle="Quick mode" />
        <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
          <div className="max-w-3xl">
            <SectionHeader compact eyebrow="Quick mode" title="Search and book" />
            <div className="mt-6 rounded-card border border-hairline bg-surface p-8 text-center shadow-level-1">
              <h2 className="text-xl font-extrabold text-ink">{message}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">Your plan builder is still here. Try again when your connection is ready.</p>
              <Button tone="primary" className="mt-5" onClick={() => query.refetch()}>Try again</Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const { trains, generatedAt } = query.data;

  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas">
      <AppHeader epoch={nowEpoch} backHref="/" backLabel="Home" subtitle="Quick mode" />
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="max-w-3xl space-y-6">
          <SectionHeader compact eyebrow="Quick mode" title="Search and book" />
          <ResultsBody
            trains={trains} generatedAt={generatedAt} sort={sort} classCode={classCode} tatkalDate={tatkalDate} nowEpoch={nowEpoch} quota={quota}
            from={from ?? ""} to={to ?? ""} onSort={(value) => setParam("sort", value)}
            onClass={(code) => setParam("class", code)} onCreate={handleCreate} onModify={() => router.push("/plan/new")}
          />
        </div>
      </div>
    </main>
  );
}
