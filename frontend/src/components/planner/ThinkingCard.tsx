"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check, ChevronRight, Sparkles, TrainFront } from "lucide-react";
import { useState } from "react";
import { ToolChecklist, type ToolChecklistItem } from "./ToolChecklist";
import { HOUSE_SPRING } from "@/lib/motion";
import { useT } from "@/i18n/use-t";
import type { StatusData } from "@/agent/schemas";

export interface ThinkingCardProps {
  status: StatusData;
  pending?: boolean;
  checklist?: ToolChecklistItem[];
}

const SCALE_IN = { initial: { scale: 0.6, opacity: 0 }, animate: { scale: 1, opacity: 1 } };

export function ThinkingCard({ status, pending, checklist }: ThinkingCardProps) {
  const t = useT();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const phase = status.phase;

  const isSearching = phase === "searching" || phase === "thinking" || pending;
  const isFound = phase === "found";
  const isNotFound = phase === "not_found";
  const isAsking = phase === "asking";

  return (
    <div className="rounded-control border border-hairline bg-canvas p-3.5 text-ink">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex shrink-0 items-center gap-2 text-xs font-semibold">
          <Sparkles className="size-3.5 shrink-0 text-saffron" aria-hidden="true" />
          <span>
            {t("thinking.label")}
            {isSearching && ` · ${t("tools.search_trains")}`}
            {isFound && ` · ${t("thinking.found", { count: status.count ?? 0 })}`}
            {isNotFound && ` · ${t("thinking.notFound")}`}
            {isAsking && ` · ${t("thinking.asking")}`}
          </span>
          {isSearching && (
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="size-1.5 rounded-full bg-rail motion-safe:animate-pulse" style={{ animationDelay: "0ms" }} />
              <span className="size-1.5 rounded-full bg-rail motion-safe:animate-pulse" style={{ animationDelay: "150ms" }} />
              <span className="size-1.5 rounded-full bg-rail motion-safe:animate-pulse" style={{ animationDelay: "300ms" }} />
            </span>
          )}
          {isFound && (
            <motion.span
              initial={reduced ? false : SCALE_IN.initial}
              animate={SCALE_IN.animate}
              transition={HOUSE_SPRING}
              className="inline-flex items-center"
            >
              <Check className="size-3.5 text-clear stroke-[3]" aria-hidden="true" />
            </motion.span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
          <span className="size-1.5 rounded-full bg-hairline" />
          <span className="size-1.5 rounded-full bg-hairline" />
          <span className="size-1.5 rounded-full bg-hairline" />
          <TrainFront className={`size-4 shrink-0 text-ink transition-transform duration-500 ease-out-quint ${isFound ? "translate-x-1" : ""}`} />
          <span className="size-1.5 rounded-full bg-hairline" />
          <span className="size-1.5 rounded-full bg-hairline" />
          <span className="size-1.5 rounded-full bg-hairline" />
        </div>

        {checklist && checklist.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="group ml-auto inline-flex min-h-7 items-center gap-1 rounded-full border border-hairline bg-surface px-2.5 text-[11px] font-medium text-ink transition-colors duration-150 hover:bg-canvas focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron"
          >
            <ChevronRight className="size-3.5 shrink-0 transition-transform duration-200 group-aria-expanded:rotate-90" aria-hidden="true" />
            {t("thinking.details")}
          </button>
        )}
      </div>

      {isSearching && (
        <div className="mt-2 space-y-1.5">
          {status.from && status.to && (
            <p className="text-xs text-ink">
              Searching trains from{" "}
              <strong className="font-semibold text-ink">
                {status.from.name} ({status.from.code})
              </strong>{" "}
              to{" "}
              <strong className="font-semibold text-ink">
                {status.to.name} ({status.to.code})
              </strong>
            </p>
          )}
          <p className="text-xs text-muted">{t("thinking.wait")}</p>
        </div>
      )}

      {open && checklist && checklist.length > 0 && (
        <div className="mt-2 text-xs text-muted">
          <ToolChecklist items={checklist} />
        </div>
      )}
    </div>
  );
}
