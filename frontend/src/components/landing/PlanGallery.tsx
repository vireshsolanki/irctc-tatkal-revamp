import { ArrowUpRight, TrainFront } from "lucide-react";
import { plannerTrains } from "@/fixtures/agent";

interface PlanCard {
  number: string;
  title: string;
  classCode: string;
  voice?: string;
  span: string;
}

const cards: PlanCard[] = [
  { number: "12902", title: "Gujarat Mail", classCode: "3A", span: "lg:col-span-7" },
  { number: "12010", title: "Shatabdi Express", classCode: "CC", span: "lg:col-span-5" },
  { number: "12310", title: "Patna Rajdhani", classCode: "3A", voice: "Planned by voice · हिन्दी", span: "lg:col-span-5" },
  { number: "12658", title: "Chennai Mail", classCode: "SL", span: "lg:col-span-7" },
];

export function PlanGallery() {
  return (
    <section aria-label="Example plans" className="my-24 scroll-mt-12">
      <div className="grid gap-6 border-b border-hairline pb-8 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7">
          <span className="block h-px w-12 bg-saffron" aria-hidden="true" />
          <p className="mt-4 text-sm font-medium text-muted">Illustrative journeys</p>
          <h2 className="mt-2 max-w-xl text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Plans, before the rush</h2>
        </div>
        <p className="max-w-sm text-sm leading-relaxed text-muted lg:col-span-4 lg:col-start-9">
          Routes and classes come from the planner fixture; availability is not implied here.
        </p>
      </div>

      <div className="mt-8 overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-surface">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {cards.map((card, index) => {
            const train = plannerTrains[card.number];
            const classCode = train?.classes.find((entry) => entry.code === card.classCode)?.code ?? card.classCode;
            const isLeadingPlan = index === 0;

            return (
              <article
                key={card.number}
                className={`relative min-h-52 p-6 sm:p-8 ${card.span} ${index === 1 ? "border-t border-hairline lg:border-t-0" : index > 1 ? "border-t border-hairline" : ""} ${index % 2 === 1 ? "bg-canvas" : ""} ${isLeadingPlan ? "lg:border-r lg:border-hairline" : ""} ${index === 2 ? "lg:border-r lg:border-hairline" : ""}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-4">
                    <span className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-xl bg-rail text-chrome">
                      <TrainFront className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-medium tabular-nums text-muted">{train?.trainNumber ?? card.number}</p>
                      <h3 className="mt-2 text-xl font-semibold tracking-tight text-ink">{card.title}</h3>
                    </div>
                  </div>
                  <ArrowUpRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                </div>
                <p className="mt-8 text-base font-medium text-ink">{train ? `${train.from} → ${train.to}` : "Route unavailable"}</p>
                <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-hairline pt-4 text-sm">
                  <span className="font-medium text-ink">Class {classCode}</span>
                  {card.voice ? <span className="text-muted">{card.voice}</span> : null}
                  <span className="text-muted">Illustrative plan</span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
