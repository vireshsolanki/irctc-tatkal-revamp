"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Languages } from "lucide-react";

const examples = [
  {
    tag: "EN",
    label: "English",
    lang: "en",
    text: "Delhi to Patna, sleeper, tomorrow",
    chips: ["NDLS", "PNBE", "SL", "Tomorrow"],
  },
  {
    tag: "GU",
    label: "ગુજરાતી",
    lang: "gu",
    text: "અમદાવાદથી મુંબઈ, AC 3 tier",
    chips: ["ADI", "BCT", "3A", "કાલે"],
  },
  {
    tag: "HI",
    label: "हिंदी",
    lang: "hi",
    text: "बेंगलुरु से चेन्नई, चेयर कार, 2 लोग",
    chips: ["SBC", "MAS", "CC", "2 लोग"],
  },
] as const;

function Example({ item }: { item: (typeof examples)[number] }) {
  return (
    <div className="grid gap-5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center sm:gap-8">
      <div className="flex items-center gap-3">
        <span className="flex h-10 min-w-12 items-center justify-center rounded-[var(--radius-control)] bg-rail px-3 text-xs font-semibold text-chrome">
          {item.tag}
        </span>
        <span className="text-sm font-medium text-muted" lang={item.lang}>{item.label}</span>
      </div>
      <div lang={item.lang}>
        <p className="text-lg font-semibold leading-snug tracking-[-0.01em] text-ink sm:text-xl">{item.text}</p>
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Journey details">
          {item.chips.map((chip) => (
            <span key={chip} className="rounded-full border border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-muted">
              {chip}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LanguageStrip() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const timer = setInterval(() => setIndex((current) => (current + 1) % examples.length), 3500);
    return () => clearInterval(timer);
  }, [reduced]);

  return (
    <section aria-label="Supported languages" className="my-20 border-t border-hairline pt-10 sm:my-24 sm:pt-12">
      <div className="mb-7 grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end sm:gap-5">
        <span className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-saffron-soft text-saffron" aria-hidden="true">
          <Languages className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <div>
          <p className="text-sm font-medium text-muted">Three languages, one clear plan</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-ink sm:text-3xl">Ask in the language you use</h2>
        </div>
      </div>
      {reduced ? (
        <div className="divide-y divide-hairline border-y border-hairline">
          {examples.map((item) => <div key={item.tag} className="py-6"><Example item={item} /></div>)}
        </div>
      ) : (
        <div className="overflow-hidden border-y border-hairline">
          <AnimatePresence mode="wait">
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="py-7 sm:py-8"
            >
              <Example item={examples[index]} />
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
