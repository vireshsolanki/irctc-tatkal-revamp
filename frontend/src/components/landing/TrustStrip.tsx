"use client";

import { Clock3, ShieldCheck, Zap } from "lucide-react";
import { useT } from "@/i18n/use-t";

const trustItems = [
  { key: "landing.facts.captcha", Icon: ShieldCheck },
  { key: "landing.facts.oneTap", Icon: Zap },
  { key: "landing.facts.night", Icon: Clock3 },
] as const;

export function TrustStrip() {
  const t = useT();

  return (
    <section
      aria-label="Why Platform 10"
      className="grid py-6 divide-y divide-hairline sm:grid-cols-3 sm:divide-x sm:divide-y-0"
    >
      {trustItems.map(({ key, Icon }) => (
        <div key={key} className="flex min-h-14 min-w-0 items-center justify-center gap-3 text-center text-base font-semibold text-ink">
          <Icon size={22} strokeWidth={1.75} className="shrink-0 text-saffron" aria-hidden="true" />
          <span className="min-w-0 break-words">{t(key)}</span>
        </div>
      ))}
    </section>
  );
}
