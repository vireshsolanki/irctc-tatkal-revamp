"use client";

import { BerthCalendar } from "../BerthCalendar";
import { Skeleton } from "../Skeleton";
import { AgentTile } from "./AgentTile";
import { DemandBoard } from "./DemandBoard";
import type {
  FragmentationResponse,
  OpsLedgerEntry,
  OpsMetrics,
  OpsShard,
} from "@/lib/contract";

export interface InventoryDetailsProps {
  shards: OpsShard[];
  selected: { train: string; klass: string; date: string };
  onSelect: (shard: OpsShard) => void;
  fragmentation?: FragmentationResponse;
  fragmentationLoading?: boolean;
  fragmentationError?: string | null;
  fragmentationMessage?: string;
  metrics: OpsMetrics;
  ledger: OpsLedgerEntry[];
  initialEpoch: number;
}

function formatTime(at: number) {
  return new Date(at).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function InventoryDetails({
  shards,
  selected,
  onSelect,
  fragmentation,
  fragmentationLoading,
  fragmentationError,
  fragmentationMessage,
  ledger,
  initialEpoch,
}: InventoryDetailsProps) {
  const selectedKey = `${selected.train}|${selected.klass}|${selected.date}`;
  const recent = [...ledger].slice(-8).reverse();

  return (
    <details className="rounded-card border border-hairline bg-surface shadow-level-1">
      <summary className="cursor-pointer p-5 text-base font-semibold text-ink">
        Inventory & planner
      </summary>

      <div className="space-y-6 border-t border-hairline p-5">
        <div>
          <label htmlFor="shard-select" className="mb-1 block text-xs font-medium text-muted">
            Select train shard
          </label>
          <select
            id="shard-select"
            className="rounded-control border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            value={selectedKey}
            onChange={(e) => {
              const val = e.target.value;
              const found = shards.find(
                (s) => `${s.trainNumber}|${s.classCode}|${s.journeyDate}` === val,
              );
              if (found) onSelect(found);
            }}
          >
            {shards.map((shard) => {
              const key = `${shard.trainNumber}|${shard.classCode}|${shard.journeyDate}`;
              return (
                <option key={shard.key ?? key} value={key}>
                  {shard.trainNumber} · {shard.classCode} · {shard.journeyDate}
                </option>
              );
            })}
          </select>
        </div>

        {fragmentationLoading && <Skeleton className="h-72 w-full rounded-card" />}
        {fragmentationError && (
          <div className="rounded-card border border-hairline bg-surface p-6 shadow-level-1">
            <p className="font-bold text-held">
              {fragmentationMessage ?? "The fragmentation map could not be loaded."}
            </p>
          </div>
        )}
        {fragmentation && <BerthCalendar data={fragmentation} />}

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-ink">Demand for tomorrow</h2>
          <DemandBoard initialEpoch={initialEpoch} />
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-ink">Planner</h2>
          <AgentTile initialEpoch={initialEpoch} />
        </section>

        <div className="border-t border-hairline pt-4">
          <p className="text-[13px] font-medium text-muted">Ledger tail</p>
          <ul className="mt-3 space-y-2">
            {recent.map((entry) => (
              <li
                key={entry.id}
                className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm"
              >
                <span className="capitalize text-ink">{entry.type}</span>
                <span className="font-mono text-xs text-muted">{entry.pnr}</span>
                <span className="font-bold tabular-nums">
                  ₹{entry.amountRupees.toLocaleString("en-IN")}
                </span>
                <span className="text-xs text-muted">{formatTime(entry.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </details>
  );
}
