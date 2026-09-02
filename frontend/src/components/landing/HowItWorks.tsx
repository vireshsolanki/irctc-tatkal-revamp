"use client";

import { useT } from "@/i18n/use-t";

export function HowItWorks() {
  const t = useT();

  const tr = (key: string, fallback: string) => {
    const res = t(key);
    return res === key ? fallback : res;
  };

  return (
    <section id="how" aria-label="How it works" className="my-16 scroll-mt-12">
      <h2 className="mb-10 text-xl font-bold tracking-tight text-ink sm:text-2xl">
        {tr("landing.how.title", "How it works")}
      </h2>

      <div className="relative ml-4 space-y-12 border-l border-hairline pl-8 sm:ml-6 sm:pl-10">
        {/* Step 1 */}
        <div className="relative">
          <div
            className="absolute -left-[45px] flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface text-xs font-semibold tabular-nums text-ink sm:-left-[49px]"
            aria-hidden="true"
          >
            1
          </div>
          <div>
            <h3 className="text-base font-semibold text-ink sm:text-lg">
              {tr("landing.how.1.title", "Say your trip")}
            </h3>
            <p className="mt-1 text-sm text-muted">
              {tr(
                "landing.how.1.desc",
                "Speak or type where you want to go. We capture stations, date, and passenger class."
              )}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex min-h-11 items-center rounded border border-hairline bg-surface px-3 py-1 text-xs font-medium text-ink">
                NDLS
              </span>
              <span className="text-xs text-muted">→</span>
              <span className="inline-flex min-h-11 items-center rounded border border-hairline bg-surface px-3 py-1 text-xs font-medium text-ink">
                PNBE
              </span>
              <span className="inline-flex min-h-11 items-center rounded border border-hairline bg-surface px-3 py-1 text-xs font-medium text-muted">
                Tomorrow
              </span>
              <span className="inline-flex min-h-11 items-center rounded border border-hairline bg-surface px-3 py-1 text-xs font-medium text-muted">
                3A
              </span>
            </div>
          </div>
        </div>

        {/* Step 2 */}
        <div className="relative">
          <div
            className="absolute -left-[45px] flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface text-xs font-semibold tabular-nums text-ink sm:-left-[49px]"
            aria-hidden="true"
          >
            2
          </div>
          <div>
            <h3 className="text-base font-semibold text-ink sm:text-lg">
              {tr("landing.how.2.title", "See honest options")}
            </h3>
            <p className="mt-1 text-sm text-muted">
              {tr(
                "landing.how.2.desc",
                "Review realistic timing and confirmation estimates before deciding."
              )}
            </p>
            <div className="mt-4 max-w-sm rounded border border-hairline bg-surface p-4">
              <div className="flex items-center justify-between text-xs font-medium text-ink">
                <span>12310 Rajdhani</span>
                <span className="text-clear">91% on time</span>
              </div>
              <p className="mt-1 text-xs text-muted">Usually 8 min late · 91% on time</p>
              <div className="mt-3">
                <div className="flex justify-between text-[11px] text-muted">
                  <span>Demand</span>
                  <span className="tabular-nums">High</span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded bg-canvas">
                  <div className="h-full w-3/4 bg-board" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Step 3 */}
        <div className="relative">
          <div
            className="absolute -left-[45px] flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface text-xs font-semibold tabular-nums text-ink sm:-left-[49px]"
            aria-hidden="true"
          >
            3
          </div>
          <div>
            <h3 className="text-base font-semibold text-ink sm:text-lg">
              {tr("landing.how.3.title", "Tap once at 10:00")}
            </h3>
            <p className="mt-1 text-sm text-muted">
              {tr(
                "landing.how.3.desc",
                "When the Tatkal window opens, confirm your payment handoff with a single tap."
              )}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <div className="flex min-h-11 items-center rounded border border-hairline bg-canvas px-4 font-mono text-sm font-semibold tabular-nums text-ink">
                00:00:05
              </div>
              <button
                type="button"
                disabled
                className="inline-flex min-h-11 items-center justify-center rounded bg-rail px-6 text-xs font-semibold uppercase tracking-wider text-chrome opacity-50"
              >
                Pay
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
