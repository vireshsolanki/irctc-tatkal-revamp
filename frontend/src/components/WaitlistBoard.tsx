"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "./Button";
import { FreshnessLabel } from "./FreshnessLabel";
import { Skeleton } from "./Skeleton";
import { fetchTrains, fetchWaitlist, findClass, findTrain } from "@/lib/contract";
import type { WaitlistEntry, WaitlistStatus } from "@/lib/contract";

const DEFAULT_TRAIN = "20686";
const DEFAULT_CLASS = "SL";
const DEFAULT_DATE = "2026-08-29";

const STATUS_META: Record<WaitlistStatus, { label: string; className: string }> = {
  waitlisted: { label: "Waitlisted", className: "bg-held/10 text-held" },
  pending_payment: { label: "Pending payment", className: "bg-caution/10 text-caution" },
  chart_frozen: { label: "Chart frozen", className: "bg-canvas text-muted" },
};

function shortTime(epoch: number) {
  return new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date(epoch));
}

function StatusChip({ status }: { status: WaitlistStatus }) {
  const meta = STATUS_META[status];
  return <span className={`inline-flex min-h-8 shrink-0 items-center rounded-full px-3 py-1 text-xs font-bold ${meta.className}`}>{meta.label}</span>;
}

function EntryRow({ entry, first }: { entry: WaitlistEntry; first: boolean }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 px-5 py-4 sm:flex-nowrap sm:gap-4 sm:px-6 ${first ? "" : "border-t border-hairline"}`}>
      <span className="w-8 shrink-0 text-2xl font-extrabold tabular-nums">{entry.position}</span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{entry.from} <span aria-hidden="true" className="text-muted">→</span> {entry.to}</p>
        {entry.pnr && <p className="mt-0.5 truncate font-mono text-xs text-muted">{entry.pnr}</p>}
      </div>
      <span className="shrink-0 font-bold tabular-nums">₹{entry.amountRupees.toLocaleString("en-IN")}</span>
      <StatusChip status={entry.status} />
      <span className="hidden shrink-0 text-xs text-muted sm:block">{shortTime(entry.requestedAt)}</span>
    </div>
  );
}

function RowSkeleton({ first }: { first: boolean }) {
  return (
    <div className={`flex items-center gap-4 px-5 py-4 sm:px-6 ${first ? "" : "border-t border-hairline"}`}>
      <Skeleton className="h-7 w-6" />
      <div className="flex-1"><Skeleton className="h-4 w-32" /></div>
      <Skeleton className="h-4 w-14" />
      <Skeleton className="h-6 w-24 rounded-full" />
    </div>
  );
}

export function WaitlistBoard({ frozenNow }: { frozenNow?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const trainId = params.get("train") ?? DEFAULT_TRAIN;
  const classCode = params.get("class") ?? DEFAULT_CLASS;

  const trainsQuery = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrains() });
  const trains = trainsQuery.data?.trains ?? [];
  const train = findTrain(trains, trainId);
  const activeClass = train ? findClass(train, classCode) : undefined;
  const date = params.get("date") ?? activeClass?.availability[0]?.date ?? DEFAULT_DATE;

  const waitlistQuery = useQuery({
    queryKey: ["waitlist", trainId, classCode, date],
    queryFn: () => fetchWaitlist(trainId, classCode, date, params.toString()),
    refetchInterval: frozenNow ? false : 5000,
  });

  const dateLabel = new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const trainLabel = train ? `${train.name} · ${train.number}` : trainId;
  const classLabel = activeClass?.label ?? classCode;

  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas text-ink">
      <header className="bg-rail text-chrome">
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-5 py-5 sm:px-8">
          <button aria-label="Back to plan builder" onClick={() => router.push("/plan/new")} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-chrome-muted transition hover:bg-chrome/10">
            <ChevronLeft size={22} />
          </button>
          <div>
            <p className="text-sm font-bold tracking-wide">Platform <span className="text-board">10</span></p>
            <p className="text-xs text-chrome-muted">Waitlist</p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-5 py-8 sm:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{trainLabel}</h1>
            <p className="mt-1 text-sm text-muted">{classLabel} · {dateLabel}</p>
          </div>
          {waitlistQuery.data && <FreshnessLabel generatedAt={waitlistQuery.data.generatedAt} />}
        </div>

        {waitlistQuery.isLoading && (
          <div className="overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-surface)]">
            {[0, 1, 2, 3].map((index) => <RowSkeleton key={index} first={index === 0} />)}
          </div>
        )}

        {waitlistQuery.isError && (
          <div className="rounded-2xl bg-surface p-6 shadow-[var(--shadow-surface)]">
            <p className="font-bold">{waitlistQuery.error instanceof Error ? waitlistQuery.error.message : "The waitlist could not be loaded."}</p>
            <Button className="mt-4" onClick={() => waitlistQuery.refetch()}>Try again</Button>
          </div>
        )}

        {waitlistQuery.data && waitlistQuery.data.entries.length === 0 && (
          <div className="rounded-2xl bg-surface p-6 shadow-[var(--shadow-surface)]">
            <p className="font-bold">Nobody is waiting for this train yet.</p>
            <p className="mt-1 text-sm text-muted">Seats may still be open. Head back to check current availability.</p>
            <Button tone="secondary" className="mt-4" onClick={() => router.push("/plan/new")}>Back to plan builder</Button>
          </div>
        )}

        {waitlistQuery.data && waitlistQuery.data.entries.length > 0 && (
          <div className="overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-surface)]">
            {waitlistQuery.data.entries.map((entry, index) => <EntryRow key={entry.position} entry={entry} first={index === 0} />)}
          </div>
        )}
      </div>
    </main>
  );
}
