"use client";

import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import type { AvailabilityState } from "@/lib/contract";
import { Button } from "@/components/Button";
import { ReliabilityBadges } from "@/components/planner/ReliabilityBadges";
import { DURATIONS, EASE_OUT_QUINT } from "@/lib/motion";
import { departureDeltaLabel, fareDeltaLabel, keyOf } from "@/lib/rank";
import type { Suggestion } from "@/lib/rank";

interface SuggesterProps {
  suggestions: Suggestion[];
  passengerCount: number;
  /** rebook with this alternative (same saved details) */
  onPick: (choice: Suggestion) => void;
  /** keyOf(train,class,date) currently rebooking → "Re-arming…" */
  busyKey?: string | null;
}

const SUGGESTION_ITEM: Variants = {
  hidden: { opacity: 0, y: 8, scale: 0.98 },
  visible: (delay: number = 0) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: DURATIONS.state, ease: EASE_OUT_QUINT, delay },
  }),
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: DURATIONS.state, ease: EASE_OUT_QUINT },
  },
};

function chipTone(state: AvailabilityState): string {
  if (state === "AVL" || state === "RAC") return "bg-clear/10 text-clear";
  if (state === "WL") return "bg-caution/10 text-caution";
  return "bg-muted/10 text-muted";
}

function dateLabel(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function Suggester({ suggestions, passengerCount, onPick, busyKey }: SuggesterProps) {
  const shouldReduceMotion = useReducedMotion();
  const cards = suggestions.filter((item) => !item.isWaitlist);
  const waitlist = suggestions.find((item) => item.isWaitlist);
  const ordered = waitlist ? [...cards, waitlist] : cards;

  if (ordered.length === 0) {
    return (
      <p className="rounded-card border border-hairline bg-surface p-6 text-sm font-medium text-muted shadow-level-1">
        No alternatives available right now.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <AnimatePresence initial={false}>
        {ordered.map((suggestion, index) => {
          const key = keyOf(suggestion.trainId, suggestion.classCode, suggestion.date);
          const busy = busyKey === key;
          const heading = suggestion.isWaitlist ? `${suggestion.rankLabel} — join the waitlist` : suggestion.rankLabel;
          return (
            <motion.article
              key={key}
              variants={SUGGESTION_ITEM}
              custom={index * 0.06}
              initial={shouldReduceMotion ? false : "hidden"}
              animate="visible"
              exit={shouldReduceMotion ? false : "exit"}
              className={`flex flex-col gap-3 rounded-card border border-hairline p-5 shadow-level-1 transition-shadow duration-200 ease-out-quint hover:shadow-level-2 ${
                suggestion.isWaitlist ? "bg-caution/5 ring-1 ring-caution/30 sm:col-span-2 xl:col-span-3" : "bg-surface"
              }`}
            >
              <p
                className={`text-xs font-bold uppercase tracking-wide ${
                  suggestion.isWaitlist ? "text-caution" : "text-muted"
                }`}
              >
                {heading}
              </p>
              <p className="text-base font-extrabold text-ink">
                {suggestion.trainName} · {suggestion.classLabel}
              </p>
              {(suggestion.reliability !== undefined || suggestion.isSpecial !== undefined) && (
                <ReliabilityBadges compact reliability={suggestion.reliability} isSpecial={suggestion.isSpecial} />
              )}
              <p className="text-sm font-medium text-muted">{dateLabel(suggestion.date)}</p>

              <p className="text-2xl font-extrabold tabular-nums text-ink">
                {suggestion.confirmChance ?? "—"}%{" "}
                <span className="text-sm font-bold text-muted">likely to confirm</span>
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex min-h-7 items-center rounded-full px-3 py-1 text-xs font-bold ${chipTone(
                    suggestion.state
                  )}`}
                >
                  {suggestion.availabilityValue}
                </span>
                <span className="text-xs font-bold tabular-nums text-ink">
                  {fareDeltaLabel(suggestion.fareDeltaTotal)}
                </span>
                <span className="text-xs font-medium text-muted">
                  {departureDeltaLabel(suggestion.departureDeltaMinutes)}
                </span>
              </div>

              <p className="text-xs font-medium tabular-nums text-muted">
                ₹{suggestion.fareTotal.toLocaleString("en-IN")} total for {passengerCount} passenger
                {passengerCount === 1 ? "" : "s"}
              </p>

              {suggestion.isWaitlist && typeof suggestion.waitlistDepth === "number" && (
                <p className="text-xs font-bold text-caution">{suggestion.waitlistDepth} ahead in the waitlist</p>
              )}

              <p className="text-xs font-medium text-muted">Same passengers · same wallet — nothing to re-enter</p>

              <Button tone="primary" disabled={busy} onClick={() => onPick(suggestion)} className="mt-1">
                {busy ? "Re-arming…" : "Book this instead →"}
              </Button>
            </motion.article>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

