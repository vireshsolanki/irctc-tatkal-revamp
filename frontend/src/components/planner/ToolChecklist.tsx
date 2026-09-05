"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check, X } from "lucide-react";
import { HOUSE_SPRING } from "@/lib/motion";
import { useT } from "@/i18n/use-t";

export interface ToolChecklistItem {
  name: string;
  state: "input-streaming" | "input-available" | "output-available" | "output-error";
  count?: number;
  errorText?: string;
}

export interface ToolChecklistProps {
  items: ToolChecklistItem[];
}

const SCALE_IN = { initial: { scale: 0.6, opacity: 0 }, animate: { scale: 1, opacity: 1 } };

export function ToolChecklist({ items }: ToolChecklistProps) {
  const t = useT();
  const reduced = useReducedMotion();

  return (
    <ol aria-live="polite" className="space-y-2 text-xs text-ink">
      {items.map((item, idx) => {
        const isInProgress = item.state === "input-streaming" || item.state === "input-available";
        return (
          <li key={idx} className="flex items-center gap-2 rounded-control">
            {isInProgress && (
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="size-1.5 rounded-full bg-rail motion-safe:animate-pulse" style={{ animationDelay: "0ms" }} />
                <span className="size-1.5 rounded-full bg-rail motion-safe:animate-pulse" style={{ animationDelay: "150ms" }} />
                <span className="size-1.5 rounded-full bg-rail motion-safe:animate-pulse" style={{ animationDelay: "300ms" }} />
              </span>
            )}
            {item.state === "output-available" && (
              <motion.span
                initial={reduced ? false : SCALE_IN.initial}
                animate={SCALE_IN.animate}
                transition={HOUSE_SPRING}
                className="inline-flex items-center"
              >
                <Check className="size-3.5 shrink-0 text-clear stroke-[3]" aria-hidden="true" />
              </motion.span>
            )}
            {item.state === "output-error" && (
              <X className="size-3.5 shrink-0 text-held" aria-hidden="true" />
            )}
            <span>{t(`tools.${item.name}`)}</span>
            {isInProgress && <span>…</span>}
            {item.state === "output-available" && typeof item.count === "number" && (
              <span className="text-muted">· found {item.count}</span>
            )}
            {item.state === "output-error" && (
              <span className="text-held">{t("tools.failed")}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
