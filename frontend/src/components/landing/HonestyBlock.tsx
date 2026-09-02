"use client";

import { useT } from "@/i18n/use-t";

export function HonestyBlock() {
  const t = useT();

  return (
    <section id="honesty" aria-label="System honesty" className="my-16 scroll-mt-12">
      <h2 className="mb-6 text-xl font-bold tracking-tight text-ink sm:text-2xl">
        {t("landing.honesty.title")}
      </h2>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {/* Real */}
        <div className="rounded border border-hairline bg-surface p-6">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-bold text-ink">Real</h3>
            <span className="inline-flex min-h-11 items-center text-xs font-semibold uppercase tracking-wider text-clear">
              Active
            </span>
          </div>
          <ul className="space-y-3 text-sm text-muted">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-board" />
              <span>Ten real trains with real Tatkal quotas.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-board" />
              <span>The booking engine, wallet, and PNR issuance.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-board" />
              <span>The 10:00 window synchronization.</span>
            </li>
          </ul>
        </div>

        {/* Simulated */}
        <div className="rounded border border-hairline bg-surface p-6">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-bold text-ink">Simulated</h3>
            <span className="inline-flex min-h-11 items-center text-xs font-semibold uppercase tracking-wider text-caution">
              Synthetic
            </span>
          </div>
          <ul className="space-y-3 text-sm text-muted">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-board" />
              <span>Delay and on-time figures are synthetic estimates.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-board" />
              <span>Confirmation odds are model predictions.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-board" />
              <span>Demand counts are synthetic benchmarks.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-board" />
              <span>No direct connection to IRCTC servers.</span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
