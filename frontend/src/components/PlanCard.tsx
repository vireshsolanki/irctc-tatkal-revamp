"use client";

import { motion, useReducedMotion } from "framer-motion";
import { findClass } from "@/lib/contract";
import type { Train } from "@/lib/contract";
import type { BookingPlan } from "@/lib/plans";
import { countdown, deriveWindow, formatOpensAt, secondsUntil } from "@/lib/window";
import { PlanHealth } from "./PlanHealth";

interface PlanCardProps {
  plan: BookingPlan;
  train?: Train;
  nowEpoch: number;
  onOpen: (planId: string) => void;
}

const ONE_DAY_SECONDS = 86_400;

function formatJourneyDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export function PlanCard({ plan, train, nowEpoch, onOpen }: PlanCardProps) {
  const reduceMotion = useReducedMotion();
  const trainClass = train ? findClass(train, plan.classCode) : undefined;
  const day = trainClass?.availability.find((item) => item.date === plan.date);
  const tatkalWindow = deriveWindow(plan.trainId, plan.classCode, plan.date, nowEpoch);
  const secondsToOpen = tatkalWindow ? secondsUntil(tatkalWindow.opensAt, nowEpoch) : 0;
  const windowLabel = !tatkalWindow
    ? "Window timing loading"
    : tatkalWindow.state === "open"
      ? "Tatkal is open"
      : tatkalWindow.state === "closed"
        ? "Tatkal window closed"
        : secondsToOpen < ONE_DAY_SECONDS
          ? `Opens in ${countdown(secondsToOpen)}`
          : `Opens ${formatOpensAt(tatkalWindow)} IST`;
  const degraded = Boolean(day && (day.state === "WL" || (day.confirmChance !== null && day.confirmChance < 70)));
  const passengerCount = plan.passengerIds.length;
  const fare = plan.farePerPassenger * passengerCount;

  return (
    <motion.button
      type="button"
      onClick={() => onOpen(plan.id)}
      whileTap={reduceMotion ? undefined : { scale: 0.99 }}
      className="w-full rounded-2xl bg-surface p-5 text-left shadow-[var(--shadow-surface)] transition hover:-translate-y-0.5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-muted">{train ? `${train.name} · ${train.number}` : "Loading train…"}</p>
          <h3 className="mt-1 text-lg font-extrabold">
            {trainClass?.label ?? plan.classCode} · {formatJourneyDate(plan.date)}
          </h3>
          <p className="mt-1 text-sm text-muted">
            {passengerCount} passenger{passengerCount === 1 ? "" : "s"}
          </p>
        </div>
        <PlanHealth train={train} classCode={plan.classCode} date={plan.date} variant="badge" />
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-hairline pt-4">
        <div>
          <p className="text-xs font-bold text-muted">Total fare</p>
          <p className="text-xl font-extrabold tabular-nums">₹{fare.toLocaleString("en-IN")}</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-bold text-muted">Window</p>
          <p className="text-sm font-bold tabular-nums text-ink">{windowLabel}</p>
        </div>
      </div>

      {degraded && (
        <p className="mt-3 rounded-lg bg-caution/10 px-3 py-2 text-xs font-bold text-caution">Filling — compare alternatives</p>
      )}

      <span className="mt-4 flex min-h-11 w-full items-center justify-center rounded-xl bg-rail px-5 py-3 text-sm font-bold text-chrome">
        Open race
      </span>
    </motion.button>
  );
}
