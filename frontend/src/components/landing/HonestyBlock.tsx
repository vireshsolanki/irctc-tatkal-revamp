"use client";

import { CheckCircle2, FlaskConical, type LucideIcon } from "lucide-react";
import { useT } from "@/i18n/use-t";
import { Reveal } from "@/components/motion/Reveal";
import { Section } from "./Section";
import { SectionHeader } from "./SectionHeader";

function Disclosure({
  kicker,
  title,
  Icon,
  items,
  accent,
}: {
  kicker: string;
  title: string;
  Icon: LucideIcon;
  items: string[];
  accent: "navy" | "saffron";
}) {
  const iconSurface = accent === "navy" ? "bg-rail text-chrome" : "bg-saffron-soft text-ink";
  const marker = accent === "navy" ? "bg-rail" : "bg-saffron";

  return (
    <div className="p-6 sm:p-8">
      <div className="flex items-center gap-4">
        <span className={`grid size-11 place-items-center rounded-xl ${iconSurface}`}>
          <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted">{kicker}</p>
          <h3 className="mt-1 break-words text-xl font-semibold tracking-tight text-ink">{title}</h3>
        </div>
      </div>
      <ul className="mt-7 space-y-4 text-sm leading-relaxed text-muted">
        {items.map((item) => (
          <li key={item} className="flex gap-3">
            <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${marker}`} aria-hidden="true" />
            <span className="min-w-0 break-words">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HonestyBlock() {
  const t = useT();

  const realItems = [
    t("landing.honesty.real.1"),
    t("landing.honesty.real.2"),
    t("landing.honesty.real.3"),
  ];

  const simulatedItems = [
    t("landing.honesty.simulated.1"),
    t("landing.honesty.simulated.2"),
    t("landing.honesty.simulated.3"),
    t("landing.honesty.simulated.4"),
  ];

  return (
    <Section id="honesty">
      <SectionHeader
        eyebrow={t("landing.honesty.eyebrow")}
        title={t("landing.honesty.title")}
      />
      <Reveal className="mt-8">
        <div className="overflow-hidden rounded-card border border-hairline bg-surface shadow-level-1 sm:grid sm:grid-cols-2 sm:divide-x sm:divide-hairline">
          <Disclosure
            kicker={t("landing.honesty.kicker")}
            title={t("landing.honesty.real")}
            Icon={CheckCircle2}
            items={realItems}
            accent="navy"
          />
          <Disclosure
            kicker={t("landing.honesty.kicker")}
            title={t("landing.honesty.simulated")}
            Icon={FlaskConical}
            items={simulatedItems}
            accent="saffron"
          />
        </div>
      </Reveal>
    </Section>
  );
}

export default HonestyBlock;
