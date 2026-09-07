"use client";

import { useReducedMotion } from "framer-motion";

export interface ThroughputBucket {
  t: number;
  done: number;
}

export function ThroughputChart({
  buckets,
  targetRps,
  windowMs = 100,
}: {
  buckets: ThroughputBucket[];
  targetRps: number;
  windowMs?: number;
}) {
  const reducedMotion = useReducedMotion();
  const recent = buckets.slice(-300);
  const factor = 1000 / windowMs;
  // Bars show each bucket scaled to req/s; the header uses the same trailing
  // 1 s window as the server's achievedRps/peakRps so the numbers agree.
  const windowBuckets = Math.max(1, Math.round(1000 / windowMs));
  let currentRps = 0;
  let observedMax = 0;
  for (let i = 0; i < recent.length; i++) {
    let sum = 0;
    for (let j = Math.max(0, i - windowBuckets + 1); j <= i; j++) sum += recent[j].done;
    const rps = i - windowBuckets + 1 >= 0 ? sum : sum * (windowBuckets / (i + 1));
    observedMax = Math.max(observedMax, rps);
    if (i === recent.length - 1) currentRps = rps;
  }
  const barMax = recent.reduce((max, b) => Math.max(max, b.done * factor), 0);
  const yMax = Math.max(targetRps * 1.2, barMax, 10);

  const width = 600;
  const height = 160;
  const padLeft = 45;
  const padRight = 15;
  const padTop = 15;
  const padBottom = 25;
  const chartWidth = width - padLeft - padRight;
  const chartHeight = height - padTop - padBottom;

  const targetY = padTop + chartHeight * (1 - targetRps / yMax);

  const totalSlots = 300;
  const slotWidth = chartWidth / totalSlots;
  const barWidth = Math.max(1, slotWidth * 0.85);

  const xLabels = [
    { text: "0s", bucket: 0 },
    { text: "5s", bucket: 50 },
    { text: "10s", bucket: 100 },
    { text: "15s", bucket: 150 },
    { text: "20s", bucket: 200 },
    { text: "25s", bucket: 250 },
    { text: "30s", bucket: 300 },
  ];

  return (
    <div className="rounded-control border border-hairline bg-canvas p-3">
      <div className="mb-1 flex items-center justify-between text-xs text-muted">
        <span className="font-semibold uppercase tracking-wider text-ink">Throughput</span>
        <span className="font-mono tabular-nums">
          {Math.round(currentRps)} req/s (peak {Math.round(observedMax)})
        </span>
      </div>
      <svg
        role="img"
        aria-label={`Throughput chart: current ${Math.round(currentRps)} req/s, target ${targetRps} req/s, peak ${Math.round(observedMax)} req/s`}
        viewBox={`0 0 ${width} ${height}`}
        className="h-40 w-full"
      >
        {/* Y Axis grid lines & labels */}
        <text
          x={padLeft - 6}
          y={padTop + 4}
          textAnchor="end"
          className="fill-current text-[10px] text-muted font-mono"
        >
          {Math.round(yMax)}
        </text>
        <line
          x1={padLeft}
          y1={padTop}
          x2={width - padRight}
          y2={padTop}
          className="stroke-hairline"
          strokeDasharray="2 2"
        />

        <text
          x={padLeft - 6}
          y={padTop + chartHeight / 2 + 4}
          textAnchor="end"
          className="fill-current text-[10px] text-muted font-mono"
        >
          {Math.round(yMax / 2)}
        </text>
        <line
          x1={padLeft}
          y1={padTop + chartHeight / 2}
          x2={width - padRight}
          y2={padTop + chartHeight / 2}
          className="stroke-hairline"
          strokeDasharray="2 2"
        />

        <text
          x={padLeft - 6}
          y={padTop + chartHeight}
          textAnchor="end"
          className="fill-current text-[10px] text-muted font-mono"
        >
          0
        </text>
        <line
          x1={padLeft}
          y1={padTop + chartHeight}
          x2={width - padRight}
          y2={padTop + chartHeight}
          className="stroke-hairline"
        />

        {/* Target line */}
        <line
          x1={padLeft}
          y1={targetY}
          x2={width - padRight}
          y2={targetY}
          strokeDasharray="4 4"
          className="stroke-saffron stroke-[1.5]"
        />
        <text
          x={width - padRight}
          y={targetY - 4}
          textAnchor="end"
          className="fill-saffron text-[10px] font-mono"
        >
          target {targetRps} req/s
        </text>

        {/* Bars */}
        {recent.map((b, i) => {
          const rps = b.done * factor;
          const barHeight = Math.min(chartHeight, (rps / yMax) * chartHeight);
          const x = padLeft + i * slotWidth;
          const y = padTop + chartHeight - barHeight;
          return (
            <rect
              key={i}
              x={x}
              y={y}
              width={barWidth}
              height={barHeight}
              rx={0.5}
              className={`fill-rail ${reducedMotion ? "" : "transition-[height,y] duration-150"}`}
            />
          );
        })}

        {/* X axis labels */}
        {xLabels.map((lbl, idx) => {
          const x = padLeft + (lbl.bucket / totalSlots) * chartWidth;
          return (
            <text
              key={idx}
              x={x}
              y={height - 8}
              textAnchor="middle"
              className="fill-current text-[10px] text-muted font-mono"
            >
              {lbl.text}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
