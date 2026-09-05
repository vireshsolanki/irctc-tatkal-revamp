"use client";

import { ArrowUpRight } from "lucide-react";
import { plannerTrains } from "@/fixtures/agent";
import { useT } from "@/i18n/use-t";
import { t as serverT } from "@/i18n";
import type { Language } from "@/lib/language";
import { Reveal } from "@/components/motion/Reveal";
import { Section } from "./Section";
import { SectionHeader } from "./SectionHeader";
import { DemandStat } from "./DemandStat";

interface PlanCard {
  number: string;
  title: string;
  classCode: string;
  voiceLanguage?: string;
}

const cards: PlanCard[] = [
  { number: "12902", title: "Gujarat Mail", classCode: "3A" },
  { number: "12010", title: "Shatabdi Express", classCode: "CC" },
  { number: "12310", title: "Patna Rajdhani", classCode: "3A", voiceLanguage: "हिन्दी" },
  { number: "12658", title: "Chennai Mail", classCode: "SL" },
];

function parseMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

export function PlanGallery({ lang }: { lang?: Language } = {}) {
  const clientT = useT();
  const t = lang
    ? (key: string, params?: Record<string, string | number>) => serverT(lang, key, params)
    : clientT;

  return (
    <Section ariaLabel={t("landing.gallery.title")}>
      <SectionHeader
        eyebrow={t("landing.gallery.eyebrow")}
        title={t("landing.gallery.title")}
        lead={t("landing.gallery.lead")}
        aside={<DemandStat />}
      />

      <div className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto -mx-5 px-5 [scrollbar-width:none] sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">
        {cards.map((card, index) => {
          const train = plannerTrains[card.number];
          const departure = train?.departure ?? "--:--";
          const arrival = train?.arrival ?? "--:--";
          const durationMin = train?.durationMin ?? 0;
          const fromCode = train?.fromCode ?? "";
          const toCode = train?.toCode ?? "";
          const durationLabel = `${Math.floor(durationMin / 60)}h ${durationMin % 60}m`;
          const isNextDay = parseMinutes(departure) + durationMin >= 1440;
          const classCode =
            train?.classes.find((entry) => entry.code === card.classCode)?.code ?? card.classCode;

          return (
            <Reveal
              key={card.number}
              delay={index * 0.06}
              className="h-full w-[82vw] shrink-0 snap-center sm:w-auto"
            >
              <article className="group flex h-full flex-col rounded-card border border-hairline bg-surface p-6 shadow-level-1 transition-[transform,box-shadow] duration-200 ease-out-quint hover:-translate-y-0.5 hover:shadow-level-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs tabular-nums text-muted">
                    {train?.trainNumber ?? card.number}
                  </span>
                  <ArrowUpRight
                    className="h-4 w-4 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </div>

                <h3 className="mt-1 text-lg font-semibold tracking-tight text-ink">
                  {card.title}
                </h3>

                <div className="mt-6">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-2xl font-semibold tabular-nums text-ink">
                      {departure}
                    </span>
                    <div className="flex flex-1 flex-col items-center px-2">
                      <span className="pb-1 text-xs text-muted">{durationLabel}</span>
                      <span className="h-px w-full bg-hairline" />
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="font-mono text-2xl font-semibold tabular-nums text-ink">
                        {arrival}
                      </span>
                      {isNextDay ? (
                        <span className="text-xs font-semibold text-saffron">
                          {t("landing.gallery.nextDay")}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-muted">
                    <span>{fromCode}</span>
                    <span>{toCode}</span>
                  </div>
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-hairline pt-4 text-xs">
                  <span className="rounded-full bg-canvas px-2.5 py-1 font-medium text-ink">
                    {t("landing.gallery.class", { code: classCode })}
                  </span>
                  {card.voiceLanguage ? (
                    <span className="rounded-full bg-canvas px-2.5 py-1 font-medium text-ink">
                      {t("landing.gallery.voice", { language: card.voiceLanguage })}
                    </span>
                  ) : null}
                  <span className="text-muted">{t("landing.gallery.illustrative")}</span>
                </div>
              </article>
            </Reveal>
          );
        })}
      </div>

      <p className="mt-4 text-xs text-muted">{t("landing.gallery.note")}</p>
    </Section>
  );
}

export default PlanGallery;
