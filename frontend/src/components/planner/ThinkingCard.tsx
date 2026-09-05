"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Sparkles, TrainFront, Check } from "lucide-react";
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
  const phase = status.phase;

  const isSearching = phase === "searching" || phase === "thinking" || pending;
  const isFound = phase === "found";
  const isNotFound = phase === "not_found";
  const isAsking = phase === "asking";

  return (
    <div className="rounded-control border border-hairline bg-canvas p-3.5 space-y-2.5 text-ink">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Sparkles className="size-3.5 text-saffron shrink-0" aria-hidden="true" />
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
      </div>

      {(isSearching || isFound) && (
        <div className="space-y-1.5">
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
          {isSearching && <p className="text-xs text-muted">{t("thinking.wait")}</p>}
          <div className="flex items-center gap-1.5 py-1" aria-hidden="true">
            <span className="size-1.5 rounded-full bg-hairline" />
            <span className="size-1.5 rounded-full bg-hairline" />
            <span className="size-1.5 rounded-full bg-hairline" />
            <TrainFront className={`size-4 text-ink shrink-0 transition-transform duration-500 ease-out-quint ${isFound ? "translate-x-1" : ""}`} />
            <span className="size-1.5 rounded-full bg-hairline" />
            <span className="size-1.5 rounded-full bg-hairline" />
            <span className="size-1.5 rounded-full bg-hairline" />
          </div>
        </div>
      )}

      {checklist && checklist.length > 0 && (
        <details className="text-xs text-muted pt-0.5">
          <summary className="cursor-pointer font-medium text-ink hover:underline">
            {t("thinking.details")}
          </summary>
          <div className="mt-2">
            <ToolChecklist items={checklist} />
          </div>
        </details>
      )}
    </div>
  );
}
