"use client";

import { useT } from "@/i18n/use-t";

export function FactsStrip() {
  const t = useT();

  return (
    <section
      aria-label="Platform facts"
      className="my-12 border-y border-hairline bg-rail py-6 text-chrome"
    >
      <div className="mx-auto flex max-w-4xl flex-col items-center justify-between divide-y divide-hairline sm:flex-row sm:divide-x sm:divide-y-0">
        <div className="flex min-h-11 flex-1 items-center justify-center gap-3 px-4 py-3 sm:py-0">
          <span className="text-3xl font-extrabold tabular-nums text-chrome">0</span>
          <span className="text-xs font-medium text-chrome-muted sm:text-sm">
            {t("landing.facts.captcha")}
          </span>
        </div>
        <div className="flex min-h-11 flex-1 items-center justify-center gap-3 px-4 py-3 sm:py-0">
          <span className="text-3xl font-extrabold tabular-nums text-chrome">1</span>
          <span className="text-xs font-medium text-chrome-muted sm:text-sm">
            {t("landing.facts.oneTap")}
          </span>
        </div>
        <div className="flex min-h-11 flex-1 items-center justify-center gap-3 px-4 py-3 sm:py-0">
          <span className="text-xs font-medium text-chrome-muted sm:text-sm">
            {t("landing.facts.night")}
          </span>
        </div>
      </div>
    </section>
  );
}
