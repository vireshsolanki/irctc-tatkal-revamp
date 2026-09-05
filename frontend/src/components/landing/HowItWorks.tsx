"use client";

import { ArrowRight, CheckCircle2, Mic, Sparkles } from "lucide-react";
import { useT } from "@/i18n/use-t";

const steps = [
  {
    Icon: Mic,
    fallbackTitle: "Say your trip",
    fallbackDescription: "Speak or type where you want to go.",
    fragment: <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink"><span className="rounded-full bg-canvas px-3 py-2">NDLS</span><ArrowRight className="h-3.5 w-3.5 text-muted" /><span className="rounded-full bg-canvas px-3 py-2">PNBE</span><span className="rounded-full bg-canvas px-3 py-2 text-muted">Tomorrow · 3A</span></div>,
  },
  {
    Icon: Sparkles,
    fallbackTitle: "See honest options",
    fallbackDescription: "Review realistic timing and confirmation estimates.",
    fragment: <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-xs"><span className="font-semibold text-ink">12310 Rajdhani</span><span className="font-semibold text-clear">91% on time</span><span className="text-muted">Timing and confirmation estimates</span><span className="text-muted">Estimate</span></div>,
  },
  {
    Icon: CheckCircle2,
    fallbackTitle: "Tap once at 10:00",
    fallbackDescription: "Confirm your payment handoff when the window opens.",
    fragment: <div className="flex items-center justify-between gap-3 text-xs"><span className="font-semibold text-ink">Plan prepared before the window</span><span className="inline-flex items-center gap-1.5 font-semibold text-clear"><CheckCircle2 className="h-4 w-4" /> Ready</span></div>,
  },
] as const;

export function HowItWorks() {
  const t = useT();
  const tr = (key: string, fallback: string) => {
    const value = t(key);
    return value === key ? fallback : value;
  };

  return (
    <section id="how" aria-label="How it works" className="my-20 scroll-mt-12 sm:my-24">
      <div className="max-w-2xl border-l-2 border-saffron pl-4">
        <p className="text-sm font-semibold text-muted">A quieter way to get ready</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          {tr("landing.how.title", "How it works")}
        </h2>
      </div>
      <ol className="mt-10 border-y border-hairline">
        {steps.map(({ Icon, fallbackTitle, fallbackDescription, fragment }, index) => (
          <li
            key={fallbackTitle}
            className="grid gap-5 border-b border-hairline py-7 last:border-b-0 sm:grid-cols-[auto_minmax(0,1fr)_minmax(17rem,0.78fr)] sm:items-center sm:gap-8 sm:py-9"
          >
            <div className="flex items-center gap-3 sm:block">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rail text-chrome">
                <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <p className="mt-0 text-sm font-semibold tabular-nums text-saffron sm:mt-3">0{index + 1}</p>
            </div>
            <div>
              <h3 className="text-xl font-semibold tracking-tight text-ink">
                {tr(`landing.how.${index + 1}.title`, fallbackTitle)}
              </h3>
              <p className="mt-2 max-w-lg text-base leading-relaxed text-muted">
                {tr(`landing.how.${index + 1}.desc`, fallbackDescription)}
              </p>
            </div>
            <div className="rounded-xl bg-canvas px-4 py-4 sm:px-5">{fragment}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}
