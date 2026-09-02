"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useT } from "@/i18n/use-t";

interface ExampleItem {
  tag: "EN" | "GU" | "HI";
  textKey: string;
  chips: string[];
}

const EXAMPLES: ExampleItem[] = [
  {
    tag: "EN",
    textKey: "landing.example.1",
    chips: ["NDLS", "PNBE", "SL", "Tomorrow"],
  },
  {
    tag: "GU",
    textKey: "landing.example.2",
    chips: ["ADI", "BCT", "3A", "આવતીકાલે"],
  },
  {
    tag: "HI",
    textKey: "landing.example.3",
    chips: ["SBC", "MAS", "CC", "2 लोग"],
  },
];

export function LanguageStrip() {
  const t = useT();
  const shouldReduceMotion = useReducedMotion();
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % EXAMPLES.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [shouldReduceMotion]);

  if (shouldReduceMotion) {
    return (
      <section aria-label="Supported languages" className="my-12 space-y-4">
        {EXAMPLES.map((item) => (
          <div
            key={item.tag}
            className="flex flex-col gap-3 rounded border border-hairline bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-9 items-center justify-center rounded border border-hairline bg-canvas font-mono text-xs font-bold text-ink">
                {item.tag}
              </span>
              <p className="text-sm font-medium text-ink">{t(item.textKey)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {item.chips.map((chip, idx) => (
                <span
                  key={idx}
                  className="inline-flex min-h-11 items-center rounded border border-hairline bg-canvas px-2.5 text-xs text-muted"
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>
        ))}
      </section>
    );
  }

  const current = EXAMPLES[currentIndex];

  return (
    <section aria-label="Language examples" className="my-12">
      <div className="relative min-h-[96px] rounded border border-hairline bg-surface p-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentIndex}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-9 items-center justify-center rounded border border-hairline bg-canvas font-mono text-xs font-bold text-ink">
                {current.tag}
              </span>
              <p className="text-sm font-medium text-ink">{t(current.textKey)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {current.chips.map((chip, idx) => (
                <span
                  key={idx}
                  className="inline-flex min-h-11 items-center rounded border border-hairline bg-canvas px-2.5 text-xs text-muted"
                >
                  {chip}
                </span>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
