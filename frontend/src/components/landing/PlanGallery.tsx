"use client";

import { ArrowUpRight } from "lucide-react";
import { plannerTrains } from "@/fixtures/agent";
import { useT } from "@/i18n/use-t";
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

function parseMinutes(timeStr: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(timeStr);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function PlanGallery() {
  const t = useT();

  return (
    <Section>
      <SectionHeader
        eyebrow={t("landing.gallery.eyebrow")}
        title={t("landing.gallery.title")}
        lead={t("landing.gallery.lead")}
        aside={<DemandStat />}
      />

      <div
        tabIndex={0}
        aria-label={t("landing.gallery.title")}
        className="mt-8 flex min-w-0 snap-x snap-mandatory gap-4 overflow-x-auto -mx-5 px-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron [scrollbar-width:none] sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4"
      >
        {cards.map((card, index) => {
          const train = plannerTrains[card.number];
          const departure = train?.departure ?? "--:--";
          const arrival = train?.arrival ?? "--:--";
          const durationMin = train?.durationMin;
          const fromCode = train?.fromCode ?? "";
          const toCode = train?.toCode ?? "";
          const departureMinutes = parseMinutes(departure);
          const arrivalMinutes = parseMinutes(arrival);
          const validDuration =
            typeof durationMin === "number" && Number.isFinite(durationMin) && durationMin >= 0;
          const hasSchedule =
            departureMinutes !== null &&
            arrivalMinutes !== null &&
            validDuration;
          const durationLabel = hasSchedule && durationMin !== undefined
            ? `${Math.floor(durationMin / 60)}h ${durationMin % 60}m`
            : "--";
          const isNextDay =
            hasSchedule && durationMin !== undefined && departureMinutes + durationMin >= 1440;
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
                    strokeWidth={1.75}
                    className="h-4 w-4 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </div>

                <h3 className="mt-1 break-words text-lg font-semibold tracking-tight text-ink">
                  {card.title}
                </h3>

                <div className="mt-6">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xl font-semibold tabular-nums text-ink">
                      {departure}
                    </span>
                    <div className="flex flex-1 flex-col items-center px-1.5">
                      <span className="pb-1 whitespace-nowrap text-[11px] text-muted">{durationLabel}</span>
                      <span className="h-px w-full bg-hairline" />
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="font-mono text-xl font-semibold tabular-nums text-ink">
                        {arrival}
                      </span>
                      {isNextDay ? (
                        <span
                          className="whitespace-nowrap text-[10px] font-semibold text-saffron"
                          aria-label={t("landing.gallery.nextDay")}
                        >
                          +1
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
