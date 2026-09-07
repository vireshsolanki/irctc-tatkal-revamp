"use client";

import Link from "next/link";
import type { GroupBooking } from "@/lib/group";

export function GroupOutcome({
  group,
  headline,
  tone,
  pnrHref,
  waitlistHref,
  trainLabel,
}: {
  group: GroupBooking;
  headline: string;
  tone: "success" | "caution" | "held";
  pnrHref: (pnr: string) => string;
  waitlistHref?: string;
  trainLabel: string;
}) {
  const toneClass = tone === "success" ? "bg-clear/10 text-clear" : tone === "caution" ? "bg-caution/10 text-caution" : "bg-held/10 text-held";
  const glyph = tone === "success" ? "✓" : tone === "caution" ? "WL" : "!";
  const partial = group.state === "partial";
  const hasWaitlist = group.members.some((member) => member.status === "waitlisted");
  const primaryPnr = group.primaryPnr ?? group.members.find((member) => member.result?.pnr)?.result?.pnr;

  return (
    <section data-testid="group-outcome" className="mx-auto flex max-w-2xl items-center py-6" role="status">
      <div className="w-full rounded-card border border-hairline bg-surface p-7 text-center shadow-level-1 sm:p-10">
        <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-2xl font-extrabold ${toneClass}`} aria-hidden="true">
          {glyph}
        </div>
        <h2 className="mt-5 text-2xl font-bold tracking-tight text-ink">{headline}</h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted">
          {partial
            ? "One berth was left for this origin when the second request landed. The waitlisted passenger keeps moving up as cancellations come in."
            : group.state === "waitlisted"
              ? "No berths were free for this origin. Each passenger is waitlisted and keeps moving up as cancellations come in."
              : `Every passenger is booked on ${trainLabel}. Keep the PNRs — they are your reservation references.`}
        </p>

        <ul role="list" className="mt-6 space-y-3 text-left">
          {group.members.map((member) => {
            const result = member.result;
            const statusClass = member.status === "confirmed" ? "bg-clear/10 text-clear" : member.status === "waitlisted" ? "bg-caution/10 text-caution" : "bg-held/10 text-held";
            const statusLabel = member.status === "confirmed" ? `CNF · ${result?.coach ?? "—"}/${result?.berth ?? "—"}` : member.status === "waitlisted" ? `WL · ${member.waitlistPosition ?? result?.waitlistPosition ?? "—"}` : "Not allocated";
            return (
              <li key={member.passenger.id} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 rounded-control border border-hairline bg-canvas px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{member.passenger.name}</p>
                  <p className="text-sm text-muted">{member.passenger.type}</p>
                </div>
                <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${statusClass}`}>{statusLabel}</span>
                <span className="font-mono text-sm tabular-nums text-ink">{result?.pnr ?? "—"}</span>
              </li>
            );
          })}
        </ul>

        {primaryPnr && (
          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
            <Link href={pnrHref(primaryPnr)} className="inline-flex min-h-11 items-center justify-center rounded-control bg-rail px-5 py-3 text-sm font-bold text-chrome shadow-level-1 transition-[background-color,box-shadow,transform] duration-150 ease-out-quint hover:bg-rail-control hover:shadow-level-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron">
              View PNR →
            </Link>
            {hasWaitlist && waitlistHref && (
              <Link href={waitlistHref} className="inline-flex min-h-11 items-center rounded-control px-2 py-3 text-sm font-bold text-muted hover:text-ink hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron">
                Track waitlist →
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
