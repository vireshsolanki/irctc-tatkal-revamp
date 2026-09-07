"use client";

import { motion } from "framer-motion";
import type { MemberStatus } from "@/lib/group";
import { cardEnter } from "@/lib/motion";
import { useEnter } from "@/lib/use-enter";
import { formatClockMs } from "@/lib/window";

export interface RaceTelemetryData {
  armedAt?: number;
  armMs?: number;
  entitlement?: number;
  queuePosition?: number;
  requestAt?: number;
  respondedAt?: number;
  bookMs?: number;
  outcome?: "confirmed" | "waitlisted" | "soldout" | "error";
  coach?: string;
  berth?: number;
  pnr?: string;
  serverBookedAt?: number;
  shardLabel?: string;
  members?: Array<{ name: string; status: MemberStatus; label: string; ms?: number; respondedAt?: number }>;
}

const BENCHMARKS = [
  "Allocator 89.14 ns/op · 0 allocs",
  "Fast reject 0.65 ns/op",
  "0 overlaps · 10,000 goroutines / 1,200 berths",
  "1,000/1,000 accepted · live DynamoDB path",
] as const;

export function RaceTelemetry({ data, rehearsing }: { data: RaceTelemetryData; rehearsing: boolean }) {
  const enter = useEnter(cardEnter);
  const outcomeLabel = data.outcome === "confirmed"
    ? "Berth allocated"
    : data.outcome === "waitlisted"
      ? "Waitlisted"
      : data.outcome === "soldout"
        ? "Fast-rejected"
        : "Failed";

  return (
    <motion.section data-testid="race-telemetry" {...enter} className="rounded-card border border-hairline bg-surface p-5 shadow-level-1">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ink">Race telemetry</h2>
        <p className="text-xs font-medium text-muted">{data.shardLabel ? `Drill shard ${data.shardLabel}` : (rehearsing ? "Live · measured in this browser" : "Live · measured in this browser")}</p>
      </div>

      <ul className="mt-4 space-y-3 text-sm">
        {data.armedAt !== undefined && (
          <li className="flex flex-wrap gap-x-2 gap-y-1">
            <span className="font-medium text-ink">Armed</span>
            <span className="font-mono tabular-nums text-muted">
              · {formatClockMs(data.armedAt)} IST · {data.armMs ?? "—"} ms round-trip · {data.entitlement ?? "—"} attempts
              {data.queuePosition ? ` · queue #${data.queuePosition}` : ""}
            </span>
          </li>
        )}
        {data.requestAt !== undefined && (
          <li className="flex flex-wrap gap-x-2 gap-y-1">
            <span className="font-medium text-ink">Request sent</span>
            <span className="font-mono tabular-nums text-muted">· {formatClockMs(data.requestAt)} IST</span>
          </li>
        )}
        {data.outcome && data.respondedAt !== undefined && (
          <li>
            <div className="flex flex-wrap gap-x-2 gap-y-1">
              <span className="font-medium text-ink">{outcomeLabel}</span>
              <span className="font-mono tabular-nums text-muted">· {formatClockMs(data.respondedAt)} IST · {data.bookMs ?? "—"} ms end-to-end</span>
              {data.outcome === "confirmed" && data.coach && data.berth !== undefined && (
                <span className="font-mono tabular-nums text-muted">· {data.coach}/{data.berth}</span>
              )}
            </div>
            {data.outcome === "soldout" && (
              <p className="mt-1 text-xs text-muted">Per-leg free counter hit zero — no berth scan, no lock (allocator fast-reject path).</p>
            )}
          </li>
        )}
        {data.pnr && (
          <li className="flex flex-wrap gap-x-2 gap-y-1">
            <span className="font-medium text-ink">PNR</span>
            <span className="font-mono tabular-nums text-muted">· {data.pnr}</span>
          </li>
        )}
        {data.members?.map((member) => (
          <li key={`${member.name}-${member.respondedAt ?? member.ms ?? "pending"}`} className="flex flex-wrap gap-x-2 gap-y-1">
            <span className="font-medium text-ink">{member.label}</span>
            {member.respondedAt !== undefined && (
              <span className="font-mono tabular-nums text-muted">Â· {formatClockMs(member.respondedAt)} IST</span>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-4 border-t border-hairline pt-3">
        <div className="grid gap-2 sm:grid-cols-2">
          {BENCHMARKS.map((benchmark) => <p key={benchmark} className="text-xs font-medium tabular-nums text-ink">{benchmark}</p>)}
        </div>
        <p className="mt-3 text-xs text-muted">Source: docs/09-engineering.md (allocator benchmarks + live-stack load tests)</p>
      </div>
    </motion.section>
  );
}
