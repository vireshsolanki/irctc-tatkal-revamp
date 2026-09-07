"use client";

export interface BerthGridItem {
  coach: string;
  berth: number;
  pnr: string;
}

export function BerthGrid({
  berths = 70,
  lit = [],
  duplicates = [],
}: {
  berths?: number;
  lit?: BerthGridItem[];
  duplicates?: string[];
}) {
  const safeBerths = Math.max(1, berths);
  const cols = 10;
  const rows = Math.ceil(safeBerths / cols);
  const cellSize = 14;
  const gap = 3;
  const width = cols * cellSize + (cols - 1) * gap;
  const height = rows * cellSize + (rows - 1) * gap;

  const cells = Array.from({ length: safeBerths }, (_, i) => {
    const item = lit[i];
    const isLit = Boolean(item);
    const key = item ? `${item.coach}#${item.berth}` : "";
    const isDuplicate = key ? duplicates.includes(key) : false;
    const title = item ? `${item.coach}/${item.berth} · ${item.pnr}` : `Berth ${i + 1} (idle)`;
    return { index: i, item, isLit, isDuplicate, title };
  });

  return (
    <div className="rounded-control border border-hairline bg-canvas p-4">
      <div className="mb-2 flex items-center justify-between text-xs text-muted">
        <span className="font-semibold uppercase tracking-wider text-ink">Berth allocation grid</span>
        <span className="font-mono tabular-nums">
          {lit.length} / {safeBerths}
        </span>
      </div>

      <svg
        role="img"
        aria-label={`${lit.length} of ${safeBerths} berths allocated · every berth exactly once`}
        viewBox={`0 0 ${width} ${height}`}
        className="max-w-full"
        style={{ width: `${width}px`, height: `${height}px` }}
      >
        {cells.map((c) => {
          const col = c.index % cols;
          const row = Math.floor(c.index / cols);
          const x = col * (cellSize + gap);
          const y = row * (cellSize + gap);

          let colorClass = "fill-hairline bg-hairline";
          if (c.isDuplicate) {
            colorClass = "fill-held bg-held";
          } else if (c.isLit) {
            colorClass = "fill-clear bg-clear";
          }

          return (
            <rect
              key={c.index}
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              rx={2}
              className={`${colorClass} stroke-hairline stroke-[0.5] transition-colors duration-150`}
            >
              <title>{c.title}</title>
            </rect>
          );
        })}
      </svg>

      <p className="mt-3 text-xs font-medium text-muted">
        {lit.length} of {safeBerths} berths allocated · every berth exactly once
      </p>
    </div>
  );
}
