"use client";

import { ArrowRight, CheckCircle2, Mic, Sparkles } from "lucide-react";
import { useT } from "@/i18n/use-t";
import { Reveal } from "@/components/motion/Reveal";
import { Section } from "./Section";
import { SectionHeader } from "./SectionHeader";

const steps = [
  {
    Icon: Mic,
    fragment: (
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink">
        <span className="rounded-full bg-canvas px-3 py-2">NDLS</span>
        <ArrowRight className="h-4 w-4 text-muted" strokeWidth={1.75} aria-hidden="true" />
        <span className="rounded-full bg-canvas px-3 py-2">PNBE</span>
        <span className="rounded-full bg-canvas px-3 py-2 text-muted">Tomorrow · 3A</span>
      </div>
    ),
  },
  {
    Icon: Sparkles,
    fragment: (
      <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-xs">
        <span className="font-semibold text-ink">12310 Rajdhani</span>
        <span className="font-semibold text-clear">91% on time</span>
        <span className="text-muted">Timing and confirmation estimates</span>
        <span className="text-muted">Estimate</span>
      </div>
    ),
  },
  {
    Icon: CheckCircle2,
    fragment: (
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-semibold text-ink">Plan prepared before the window</span>
        <span className="inline-flex items-center gap-1.5 font-semibold text-clear">
          <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> Ready
        </span>
      </div>
    ),
  },
] as const;

export function HowItWorks() {
  const t = useT();

  return (
    <Section id="how">
      <SectionHeader
        eyebrow={t("landing.how.eyebrow")}
        title={t("landing.how.title")}
      />
      <ol className="mt-10 border-y border-hairline">
        {steps.map(({ Icon, fragment }, index) => {
          const isConnectorRow = index < 2;
          return (
            <Reveal
              as="li"
              key={index}
              delay={index * 0.08}
              className={`grid gap-5 border-b border-hairline py-7 last:border-b-0 sm:grid-cols-[auto_minmax(0,1fr)_minmax(17rem,0.78fr)] sm:items-center sm:gap-8 sm:py-9 ${
                isConnectorRow
                  ? "relative before:hidden sm:before:block before:absolute before:left-[1.375rem] before:top-14 before:bottom-0 before:w-px before:bg-hairline"
                  : ""
              }`}
            >
              <div className="flex items-center gap-3 sm:flex sm:w-11 sm:flex-col sm:items-center">
                <span className="relative z-10 flex h-10 w-10 items-center justify-center rounded-xl bg-rail text-chrome">
                  <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <p className="relative z-10 mt-0 inline-block bg-canvas text-sm font-semibold tabular-nums text-saffron sm:mt-3 sm:w-11 sm:text-center">
                  0{index + 1}
                </p>
              </div>
              <div className="min-w-0">
                <h3 className="break-words text-xl font-semibold tracking-tight text-ink">
                  {t(`landing.how.${index + 1}.title`)}
                </h3>
                <p className="mt-2 max-w-lg break-words text-base leading-relaxed text-muted">
                  {t(`landing.how.${index + 1}.desc`)}
                </p>
              </div>
              <div className="min-w-0 rounded-card border border-hairline bg-surface p-4 shadow-level-1">
                {fragment}
              </div>
            </Reveal>
          );
        })}
      </ol>
    </Section>
  );
}

export default HowItWorks;
