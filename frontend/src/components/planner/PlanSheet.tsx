"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";
import { Button } from "../Button";
import { useT } from "@/i18n/use-t";
import { sheet } from "@/lib/motion";

export interface PlanSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function PlanSheet({ open, onClose, title, children }: PlanSheetProps) {
  const t = useT();
  const reduced = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      const trigger = previousFocusRef.current;
      previousFocusRef.current = null;
      if (trigger?.isConnected) requestAnimationFrame(() => trigger.focus());
      return;
    }

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => panelRef.current?.focus());
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [open]);

  return (
    <AnimatePresence initial={reduced ? false : undefined}>
      {open && (
        <>
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-night/40"
          />
          <motion.div
            ref={panelRef}
            variants={sheet}
            initial="hidden"
            animate="visible"
            exit="exit"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            onClick={(event: MouseEvent<HTMLDivElement>) => event.stopPropagation()}
            className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-hero bg-surface p-5 shadow-level-3 focus:outline-none"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-hairline" aria-hidden="true" />
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id={titleId} className="text-base font-semibold text-ink">{title}</h2>
              <Button tone="secondary" size="sm" type="button" onClick={onClose} aria-label={t("planner.closeSheet")}>
                <X size={16} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
