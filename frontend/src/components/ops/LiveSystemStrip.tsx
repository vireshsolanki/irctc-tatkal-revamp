"use client";

import { FreshnessLabel } from "../FreshnessLabel";
import type { OpsMetrics } from "@/lib/contract";

export interface LiveSystemStripProps {
  metrics: OpsMetrics;
  generatedAt: number;
}

export function LiveSystemStrip({ metrics, generatedAt }: LiveSystemStripProps) {
  const overall = metrics.overall;

  const tiles = [
    { label: "req/s", value: overall.reqPerSecond.toFixed(1) },
    { label: "Requests", value: overall.requests.toLocaleString("en-IN") },
    { label: "Allocations", value: overall.allocations.toLocaleString("en-IN") },
    { label: "Rejects", value: overall.rejects.toLocaleString("en-IN") },
    {
      label: "Oversells",
      value: overall.oversells.toLocaleString("en-IN"),
      caption: overall.oversells === 0 ? "zero oversells" : "oversell detected",
      tone: overall.oversells === 0 ? "text-clear" : "text-held",
    },
    { label: "Jain index", value: metrics.jainIndex.toFixed(2) },
  ];

  return (
    <section className="rounded-card border border-hairline bg-surface p-5 shadow-level-1">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">Live system</h2>
        <FreshnessLabel generatedAt={generatedAt} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-control border border-hairline bg-canvas p-3">
            <div className="text-xs font-medium uppercase tracking-wider text-muted">{tile.label}</div>
            <div className={`mt-1 font-mono text-2xl font-bold tabular-nums ${tile.tone ?? "text-ink"}`}>
              {tile.value}
            </div>
            {tile.caption && (
              <div className={`mt-1 text-xs font-medium ${tile.tone ?? "text-muted"}`}>{tile.caption}</div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span
          className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3.5 text-xs font-bold ${
            metrics.invariantOk ? "bg-clear/10 text-clear" : "bg-held/10 text-held"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${metrics.invariantOk ? "bg-clear" : "bg-held"}`}
            aria-hidden="true"
          />
          {metrics.invariantOk ? "Invariant holds" : "Invariant violated"}
        </span>

        <span
          className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3.5 text-xs font-bold ${
            metrics.reconciliationOk ? "bg-clear/10 text-clear" : "bg-held/10 text-held"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${metrics.reconciliationOk ? "bg-clear" : "bg-held"}`}
            aria-hidden="true"
          />
          {metrics.reconciliationOk ? "Reconciliation clean" : "Reconciliation mismatch"}
        </span>
      </div>
    </section>
  );
}
