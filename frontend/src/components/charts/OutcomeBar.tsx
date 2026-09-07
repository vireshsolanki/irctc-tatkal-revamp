"use client";

import { useReducedMotion } from "framer-motion";

export interface OutcomeBarProps {
  confirmed: number;
  soldOut: number;
  waitlisted: number;
  walletRejected: number;
  failed: number;
  total: number;
}

export function OutcomeBar({
  confirmed,
  soldOut,
  waitlisted,
  walletRejected,
  failed,
  total: propTotal,
}: OutcomeBarProps) {
  const reducedMotion = useReducedMotion();
  const computedTotal = confirmed + soldOut + waitlisted + walletRejected + failed;
  const total = Math.max(propTotal, computedTotal, 0);

  const pct = (val: number) => (total > 0 ? (val / total) * 100 : 0);

  const segments = [
    { label: "Confirmed", count: confirmed, pct: pct(confirmed), fillClass: "fill-clear", bgClass: "bg-clear" },
    { label: "Fast-rejected", count: soldOut, pct: pct(soldOut), fillClass: "fill-caution", bgClass: "bg-caution" },
    { label: "Waitlisted", count: waitlisted, pct: pct(waitlisted), fillClass: "fill-saffron", bgClass: "bg-saffron" },
    { label: "Wallet hold", count: walletRejected, pct: pct(walletRejected), fillClass: "fill-held", bgClass: "bg-held" },
    { label: "Errors", count: failed, pct: pct(failed), fillClass: "fill-muted", bgClass: "bg-muted" },
  ];

  const barWidth = 600;
  const barHeight = 24;

  let accumulatedX = 0;

  return (
    <div className="rounded-control border border-hairline bg-canvas p-4">
      <div className="mb-2 flex items-center justify-between text-xs text-muted">
        <span className="font-semibold uppercase tracking-wider text-ink">Outcomes</span>
        <span className="font-mono tabular-nums">Total: {total.toLocaleString("en-IN")}</span>
      </div>

      <svg
        role="img"
        aria-label={`Outcome bar: ${confirmed} confirmed (${pct(confirmed).toFixed(1)}%), ${soldOut} fast-rejected (${pct(soldOut).toFixed(1)}%), ${waitlisted} waitlisted (${pct(waitlisted).toFixed(1)}%), ${walletRejected} wallet rejected (${pct(walletRejected).toFixed(1)}%), ${failed} failed (${pct(failed).toFixed(1)}%)`}
        viewBox={`0 0 ${barWidth} ${barHeight}`}
        className="w-full rounded overflow-hidden"
        style={{ height: `${barHeight}px` }}
      >
        <rect width={barWidth} height={barHeight} className="fill-canvas" />
        {total > 0 &&
          segments.map((seg, i) => {
            const segWidth = (seg.count / total) * barWidth;
            const x = accumulatedX;
            accumulatedX += segWidth;
            if (segWidth <= 0) return null;
            return (
              <rect
                key={i}
                x={x}
                y={0}
                width={segWidth}
                height={barHeight}
                className={`${seg.fillClass} ${reducedMotion ? "" : "transition-[width,x] duration-150"}`}
              >
                <title>{`${seg.label}: ${seg.count} (${seg.pct.toFixed(1)}%)`}</title>
              </rect>
            );
          })}
      </svg>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
        {segments.map((seg, idx) => (
          <div key={idx} className="flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 rounded-xs ${seg.bgClass}`} aria-hidden="true" />
            <span className="font-medium text-ink">{seg.label}:</span>
            <span className="font-mono tabular-nums text-muted">
              {seg.count.toLocaleString("en-IN")} ({seg.pct.toFixed(1)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
