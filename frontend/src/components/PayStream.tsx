"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check, X } from "lucide-react";

/**
 * Presentational staged-payment stream. RaceScreen owns all choreography
 * (timers, promise races); this component only renders whatever stage list
 * it is handed. No circular spinners — the active row is a pulsing width bar.
 */
export type StageKey = "proof" | "wallet" | "berth" | "settlement" | "pnr";
export type StageStatus = "pending" | "active" | "done" | "failed";
export interface PayStreamStage {
  key: StageKey;
  label: string;
  status: StageStatus;
  detail?: string;
}

function shortBeacon(beacon?: string): string {
  return beacon && beacon.length > 10 ? `${beacon.slice(0, 6)}…${beacon.slice(-4)}` : beacon ?? "";
}

export function PayStream({ stages, amount, pnr, beacon }: { stages: PayStreamStage[]; amount: number; pnr?: string; beacon?: string }) {
  const reduced = useReducedMotion();
  return (
    <div data-testid="pay-stream" className="rounded-2xl bg-surface p-6 shadow-[var(--shadow-surface)]">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-muted">Booking <span className="tabular-nums">₹{amount.toLocaleString("en-IN")}</span></p>
        {pnr && <p className="font-mono text-sm tabular-nums text-clear">{pnr}</p>}
      </div>
      <ul className="mt-5 space-y-3">
        {stages.map((stage, index) => (
          <motion.li
            key={stage.key}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reduced ? { duration: 0 } : { delay: index * 0.06, type: "spring", stiffness: 100, damping: 20 }}
            className="rounded-xl bg-canvas p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <span className={`text-sm font-bold ${stage.status === "failed" ? "text-held" : stage.status === "done" ? "text-clear" : stage.status === "active" ? "text-ink" : "text-muted"}`}>{stage.label}</span>
              {stage.status === "done" && (
                <motion.span initial={reduced ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 100, damping: 20 }} className="flex h-6 w-6 items-center justify-center rounded-full bg-clear/15 text-clear">
                  <Check size={14} aria-hidden="true" />
                </motion.span>
              )}
              {stage.status === "failed" && (
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-held/15 text-held"><X size={14} aria-hidden="true" /></span>
              )}
              {stage.status === "pending" && <span className="h-2 w-2 rounded-full bg-disabled-ash" aria-hidden="true" />}
            </div>
            {stage.status === "active" && (
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-hairline" role="status" aria-label={`${stage.label} in progress`}>
                <motion.div
                  className="h-full rounded-full bg-rail"
                  animate={reduced ? { width: "55%" } : { width: ["12%", "88%", "12%"] }}
                  transition={reduced ? { duration: 0 } : { duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
                />
              </div>
            )}
            {stage.key === "proof" && (stage.status === "active" || stage.status === "done") && beacon && (
              <p className="mt-2 font-mono text-xs text-muted">Proof signed · beacon {shortBeacon(beacon)}</p>
            )}
            {stage.status === "failed" && stage.detail && <p className="mt-2 text-xs leading-5 text-held">{stage.detail}</p>}
            {stage.key === "pnr" && stage.status === "done" && stage.detail && <p className="mt-2 font-mono text-sm tabular-nums text-ink">{stage.detail}</p>}
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
