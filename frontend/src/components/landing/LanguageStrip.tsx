"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useT } from "@/i18n/use-t";
import { fadeSlideX } from "@/lib/motion";
import { Section } from "./Section";
import { SectionHeader } from "./SectionHeader";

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

export function LanguageStrip() {
  const t = useT();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);

  useEffect(() => {
    const handleVisibility = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  useEffect(() => {
    const isAutomated = typeof navigator !== "undefined" && navigator.webdriver === true;
    if (reduced || isHovered || isTabHidden || isAutomated) return;
    const timer = setInterval(() => {
      setIndex((current) => (current + 1) % examples.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [reduced, isHovered, isTabHidden]);

  const activeExample = examples[index];

  return (
    <Section>
      <SectionHeader
        compact
        eyebrow={t("landing.language.eyebrow")}
        title={t("landing.language.title")}
        className="lg:items-center"
        aside={
          reduced ? (
            <div className="divide-y divide-hairline">
              {examples.map((item) => (
                <div
                  key={item.tag}
                  tabIndex={0}
                  aria-label={`${item.label}: ${item.text}`}
                  className="flex min-w-0 items-center gap-2 whitespace-nowrap overflow-x-auto py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:py-3.5"
                >
                  <span className="flex h-9 shrink-0 items-center justify-center rounded-control bg-rail px-3 text-xs font-semibold text-chrome">
                    {item.tag}
                  </span>
                  <span className="shrink-0 text-sm text-muted" lang={item.lang}>
                    {item.label}
                  </span>
                  <span className="shrink-0 text-base font-semibold text-ink lg:text-lg" lang={item.lang}>
                    {item.text}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
                  {item.chips.map((chip) => (
                    <span
                      key={chip}
                      className="shrink-0 rounded-full border border-hairline bg-surface px-2.5 py-1 text-[11px] font-medium text-muted"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div
              className="min-w-0 overflow-hidden"
              onMouseEnter={() => setIsHovered(true)}
              onMouseLeave={() => setIsHovered(false)}
              onFocus={() => setIsHovered(true)}
              onBlur={() => setIsHovered(false)}
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
                <div className="relative min-w-0 flex-1 overflow-hidden">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={index}
                      variants={fadeSlideX}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      tabIndex={0}
                      aria-label={`${activeExample.label}: ${activeExample.text}`}
                      className="flex min-w-0 items-center gap-2 whitespace-nowrap overflow-x-auto py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                      <span className="flex h-9 shrink-0 items-center justify-center rounded-control bg-rail px-3 text-xs font-semibold text-chrome">
                        {activeExample.tag}
                      </span>
                      <span className="hidden 2xl:inline shrink-0 text-sm text-muted" lang={activeExample.lang}>
                        {activeExample.label}
                      </span>
                      <span
                        className="shrink-0 text-base font-semibold text-ink lg:text-lg"
                        lang={activeExample.lang}
                      >
                        {activeExample.text}
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
                      {activeExample.chips.map((chip) => (
                        <span
                          key={chip}
                          className="shrink-0 rounded-full border border-hairline bg-surface px-2.5 py-1 text-[11px] font-medium text-muted"
                        >
                          {chip}
                        </span>
                      ))}
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div className="flex shrink-0 items-center" role="group" aria-label={t("landing.language.title")}>
                  {examples.map((item, i) => (
                    <button
                      key={item.tag}
                      type="button"
                      onClick={() => setIndex(i)}
                      aria-label={item.label}
                      aria-pressed={index === i}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center p-3 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron"
                    >
                      <span
                        className={`size-2 rounded-full transition-colors duration-150 ease-out-quint ${
                          index === i ? "bg-rail" : "bg-hairline"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )
        }
      />
    </Section>
  );
}

export default LanguageStrip;
