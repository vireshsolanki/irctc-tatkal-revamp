import type { OpsLedgerEntry, OpsMetrics } from "@/lib/contract";

function StatusChip({ ok, okLabel, badLabel }: { ok: boolean; okLabel: string; badLabel: string }) {
  return (
    <span className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold ${ok ? "bg-clear/10 text-clear" : "bg-held/10 text-held"}`}>
      <span className={`h-2 w-2 rounded-full ${ok ? "bg-clear" : "bg-held"}`} aria-hidden="true" />
      {ok ? okLabel : badLabel}
    </span>
  );
}

// Fixed 9-cell layout (3x3): index-based borders keep this a single joined surface (never separate cards).
const CELL_COUNT = 9;
const CELL_COLS = 3;
function cellBorder(index: number) {
  const classes = ["border-hairline"];
  if (index !== CELL_COUNT - 1) classes.push("border-b");
  if (index % CELL_COLS !== CELL_COLS - 1) classes.push("sm:border-r");
  if (index >= CELL_COUNT - CELL_COLS && index < CELL_COUNT - 1) classes.push("sm:border-b-0");
  return classes.join(" ");
}

function formatTime(at: number) {
  return new Date(at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

export function OpsMetricsBoard({ metrics, ledger }: { metrics: OpsMetrics; ledger: OpsLedgerEntry[] }) {
  const overall = metrics.overall;
  const cells: Array<{ label: string; value: string; tone?: string; caption?: string }> = [
    { label: "Requests", value: overall.requests.toLocaleString("en-IN") },
    { label: "Allocations", value: overall.allocations.toLocaleString("en-IN") },
    { label: "Rejects", value: overall.rejects.toLocaleString("en-IN") },
    { label: "Blocked attempts", value: overall.verificationRejects.toLocaleString("en-IN"), caption: "verification" },
    { label: "Tickets sold", value: overall.ticketsSold.toLocaleString("en-IN") },
    { label: "Oversells", value: overall.oversells.toLocaleString("en-IN"), tone: overall.oversells === 0 ? "text-clear" : "text-held", caption: overall.oversells === 0 ? "zero oversells" : "oversell detected" },
    { label: "Jain index", value: metrics.jainIndex.toFixed(2) },
    { label: "Payment failures", value: overall.paymentFailures.toLocaleString("en-IN") },
    { label: "Compensations", value: overall.compensations.toLocaleString("en-IN") },
  ];
  const recent = [...ledger].slice(-8).reverse();

  return (
    <section className="overflow-hidden rounded-card border border-hairline bg-surface shadow-level-1">
      <div className="grid grid-cols-1 sm:grid-cols-3">
        {cells.map((cell, index) => (
          <div key={cell.label} className={`px-5 py-5 ${cellBorder(index)}`}>
            <p className="text-[13px] font-medium text-muted">{cell.label}</p>
            <p className={`mt-1 text-2xl font-extrabold tabular-nums ${cell.tone ?? "text-ink"}`}>{cell.value}</p>
            {cell.caption && <p className={`mt-1 text-xs font-medium ${cell.tone ?? "text-muted"}`}>{cell.caption}</p>}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-hairline px-5 py-4">
        <StatusChip ok={metrics.invariantOk} okLabel="Invariant holds" badLabel="Invariant violated" />
        <StatusChip ok={metrics.reconciliationOk} okLabel="Reconciliation clean" badLabel="Reconciliation mismatch" />
      </div>
      <div className="border-t border-hairline px-5 py-4">
        <p className="text-[13px] font-medium text-muted">Ledger tail</p>
        <ul className="mt-3 space-y-2">
          {recent.map((entry) => (
            <li key={entry.id} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
              <span className="capitalize text-ink">{entry.type}</span>
              <span className="font-mono text-xs text-muted">{entry.pnr}</span>
              <span className="font-bold tabular-nums">₹{entry.amountRupees.toLocaleString("en-IN")}</span>
              <span className="text-xs text-muted">{formatTime(entry.at)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
