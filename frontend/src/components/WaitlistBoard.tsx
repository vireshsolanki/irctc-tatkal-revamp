"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { AppHeader } from "./brand/AppHeader";
import { Button } from "./Button";
import { FreshnessLabel } from "./FreshnessLabel";
import { SectionHeader } from "./landing/SectionHeader";
import { Reveal } from "./motion/Reveal";
import { Skeleton } from "./Skeleton";
import { fetchTrains, fetchWaitlist, findClass, findTrain } from "@/lib/contract";
import type { WaitlistEntry, WaitlistStatus } from "@/lib/contract";
import { trains as fixtureTrains } from "@/fixtures/trains";
import { useServerClock } from "@/lib/session";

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

export function WaitlistBoard({ initialEpoch, frozenNow }: { initialEpoch: number; frozenNow?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const nowEpoch = useServerClock(initialEpoch, frozenNow);
  const trainId = params.get("train") ?? DEFAULT_TRAIN;
  const classCode = params.get("class") ?? DEFAULT_CLASS;

  const trainsQuery = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrains() });
  const trains = trainsQuery.data?.trains ?? [];
  const train = findTrain(trains, trainId) ?? findTrain(fixtureTrains, trainId);
  const activeClass = train ? findClass(train, classCode) : undefined;
  const date = params.get("date") ?? activeClass?.availability[0]?.date ?? DEFAULT_DATE;

  const waitlistQuery = useQuery({
    queryKey: ["waitlist", trainId, classCode, date],
    queryFn: () => fetchWaitlist(trainId, classCode, date, params.toString()),
    refetchInterval: frozenNow ? false : 5000,
  });

  const dateLabel = new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const classLabel = activeClass?.label ?? classCode;

  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas text-ink">
      <AppHeader epoch={nowEpoch} backHref="/plans" backLabel="Your plans" subtitle="Waitlist" />

      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="max-w-3xl space-y-6">
          <SectionHeader
            compact
            eyebrow="Waitlist"
            title={train ? train.name : "Your waitlist"}
            aside={
              <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
                <p className="text-sm font-medium text-muted">{train ? `${train.number} · ` : `${trainId} · `}{classLabel} · {dateLabel}</p>
                {waitlistQuery.data && <FreshnessLabel generatedAt={waitlistQuery.data.generatedAt} />}
              </div>
            }
          />

          {waitlistQuery.isLoading && (
            <div className="overflow-hidden rounded-card border border-hairline bg-surface shadow-level-1">
              {[0, 1, 2, 3].map((index) => <RowSkeleton key={index} first={index === 0} />)}
            </div>
          )}

          {waitlistQuery.isError && (
            <div className="rounded-card border border-hairline bg-surface p-6 shadow-level-1">
              <p className="font-bold">{waitlistQuery.error instanceof Error ? waitlistQuery.error.message : "The waitlist could not be loaded."}</p>
              <Button tone="primary" className="mt-4" onClick={() => waitlistQuery.refetch()}>Try again</Button>
            </div>
          )}

          {waitlistQuery.data && waitlistQuery.data.entries.length === 0 && (
            <div className="rounded-card border border-hairline bg-surface p-6 shadow-level-1">
              <p className="font-bold">Nobody is waiting for this train yet.</p>
              <p className="mt-1 text-sm text-muted">Seats may still be open. Head back to check current availability.</p>
              <Button tone="secondary" className="mt-4" onClick={() => router.push("/plan/new")}>Back to plan builder</Button>
            </div>
          )}

          {waitlistQuery.data && waitlistQuery.data.entries.length > 0 && (
            <div className="overflow-hidden rounded-card border border-hairline bg-surface shadow-level-1">
              {waitlistQuery.data.entries.map((entry, index) => (
                <Reveal key={entry.position} delay={index * 0.05} as="div">
                  <EntryRow entry={entry} first={index === 0} />
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
