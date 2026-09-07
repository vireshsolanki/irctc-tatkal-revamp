"use client";

import { useReducedMotion } from "framer-motion";

export interface LatencyHistogramProps {
  histogram: Array<{
    le: number | null;
    confirmed: number;
    rejected: number;
  }>;
}

const LABELS = [
  "≤5 ms",
  "10 ms",
  "20 ms",
  "50 ms",
  "100 ms",
  "200 ms",
  "500 ms",
  "1 s",
  "2 s",
  "5 s",
  ">5 s",
];

export function LatencyHistogram({ histogram }: LatencyHistogramProps) {
  const reducedMotion = useReducedMotion();

  // Convert cumulative to discrete bucket values
  const discrete: Array<{ confirmed: number; rejected: number; total: number }> = [];
  for (let i = 0; i < LABELS.length; i++) {
    const current = histogram[i] ?? { confirmed: 0, rejected: 0 };
    const prev = i > 0 ? (histogram[i - 1] ?? { confirmed: 0, rejected: 0 }) : { confirmed: 0, rejected: 0 };
    const conf = Math.max(0, current.confirmed - prev.confirmed);
    const rej = Math.max(0, current.rejected - prev.rejected);
    discrete.push({ confirmed: conf, rejected: rej, total: conf + rej });
  }

  const maxCount = Math.max(1, ...discrete.map((d) => d.total));

  const width = 600;
  const height = 160;
  const padLeft = 45;
  const padRight = 15;
  const padTop = 20;
  const padBottom = 25;
  const chartWidth = width - padLeft - padRight;
  const chartHeight = height - padTop - padBottom;
  const slotWidth = chartWidth / LABELS.length;
  const barWidth = Math.min(28, slotWidth * 0.7);

  const totalAll = discrete.reduce((acc, d) => acc + d.total, 0);

  return (
    <div className="rounded-control border border-hairline bg-canvas p-3">
      <div className="mb-1 flex items-center justify-between text-xs text-muted">
        <span className="font-semibold uppercase tracking-wider text-ink">Latency distribution</span>
        <span className="font-mono tabular-nums">Total: {totalAll}</span>
      </div>
      <svg
        role="img"
        aria-label={`Latency histogram: total ${totalAll} completions across 11 buckets from ≤5 ms to >5 s`}
        viewBox={`0 0 ${width} ${height}`}
        className="h-40 w-full"
      >
        {/* Baseline */}
        <line
          x1={padLeft}
          y1={padTop + chartHeight}
          x2={width - padRight}
          y2={padTop + chartHeight}
          className="stroke-hairline"
        />

        {discrete.map((item, i) => {
          const x = padLeft + i * slotWidth + (slotWidth - barWidth) / 2;
          const confHeight = (item.confirmed / maxCount) * chartHeight;
          const rejHeight = (item.rejected / maxCount) * chartHeight;
          const totalHeight = confHeight + rejHeight;

          const confY = padTop + chartHeight - confHeight;
          const rejY = confY - rejHeight;

          return (
            <g key={i}>
              {/* Confirmed portion (bottom) */}
              {item.confirmed > 0 && (
                <rect
                  x={x}
                  y={confY}
                  width={barWidth}
                  height={confHeight}
                  rx={0.5}
                  className={`fill-rail ${reducedMotion ? "" : "transition-[height,y] duration-150"}`}
                >
                  <title>{`${LABELS[i]}: ${item.confirmed} confirmed`}</title>
                </rect>
              )}
              {/* Rejected portion (top) */}
              {item.rejected > 0 && (
                <rect
                  x={x}
                  y={rejY}
                  width={barWidth}
                  height={rejHeight}
                  rx={0.5}
                  className={`fill-caution ${reducedMotion ? "" : "transition-[height,y] duration-150"}`}
                >
                  <title>{`${LABELS[i]}: ${item.rejected} rejected`}</title>
                </rect>
              )}
              {/* Count label above bar */}
              {item.total > 0 && (
                <text
                  x={x + barWidth / 2}
                  y={padTop + chartHeight - totalHeight - 3}
                  textAnchor="middle"
                  className="fill-current text-[8px] font-mono tabular-nums text-muted"
                >
                  {item.total}
                </text>
              )}
              {/* X label */}
              <text
                x={x + barWidth / 2}
                y={height - 8}
                textAnchor="middle"
                className="fill-current text-[10px] font-mono text-muted"
              >
                {LABELS[i]}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
