"use client";

import { useState, useRef, useEffect, type ReactNode } from "react";
import { useT } from "@/i18n/use-t";

export interface GlossaryTipProps {
  term: "TQWL" | "RAC" | "chart";
  children?: ReactNode;
}

export function GlossaryTip({ term, children }: GlossaryTipProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  return (
    <span ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-11 min-w-11 items-center px-1 text-ink underline decoration-dotted underline-offset-4"
      >
        {children ?? term}
      </button>
      {open && (
        <div
          role="tooltip"
          className="absolute z-20 mt-1 w-64 rounded-control border border-hairline bg-surface p-3 text-xs text-ink shadow-level-2"
        >
          {t(`glossary.${term}`)}
        </div>
      )}
    </span>
  );
}