"use client";

import { ShieldCheck, Target, Zap } from "lucide-react";
import { useT } from "@/i18n/use-t";

const facts = [
  { key: "landing.facts.captcha", Icon: ShieldCheck },
  { key: "landing.facts.oneTap", Icon: Zap },
  { key: "landing.facts.night", Icon: Target },
] as const;

export function FactsStrip() {
  const t = useT();

  return (
    <section
      aria-label="Platform facts"
      className="-mx-5 border-b border-hairline bg-surface px-5 sm:-mx-8 sm:px-8"
    >
      <div className="mx-auto grid max-w-5xl divide-y divide-hairline sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {facts.map(({ key, Icon }) => (
          <div key={key} className="flex min-h-20 items-center gap-3 py-5 sm:px-7">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-saffron-soft text-saffron">
              <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold leading-snug text-ink">{t(key)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
