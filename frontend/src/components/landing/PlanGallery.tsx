import { plannerTrains } from "@/fixtures/agent";

interface PlanCardData {
  number: string;
  name: string;
  route: string;
  classCode: string;
  voiceTag?: string;
  spanClass: string;
}

export function PlanGallery() {
  const cards: PlanCardData[] = [
    {
      number: "12902",
      name: "Gujarat Mail",
      route: "Ahmedabad → Mumbai Central",
      classCode: "3A",
      spanClass: "lg:col-span-7",
    },
    {
      number: "12010",
      name: "Shatabdi Express",
      route: "Ahmedabad → Mumbai Central",
      classCode: "CC",
      spanClass: "lg:col-span-5",
    },
    {
      number: "12310",
      name: "Patna Rajdhani",
      route: "New Delhi → Patna Junction",
      classCode: "3A",
      voiceTag: "Planned by voice · हिंदी",
      spanClass: "lg:col-span-5",
    },
    {
      number: "12658",
      name: "Chennai Mail",
      route: "KSR Bengaluru → MGR Chennai Central",
      classCode: "SL",
      spanClass: "lg:col-span-7",
    },
  ];

  // Pull accurate route/class from the fixture, but keep the curated short
  // display name — the fixture's full official name (e.g. "Ahmedabad–Mumbai
  // Central Shatabdi Express") just restates the route line below it.
  const resolvedCards = cards.map((card) => {
    const fixture = plannerTrains[card.number];

    return {
      number: fixture?.trainNumber ?? card.number,
      name: card.name,
      route: fixture ? `${fixture.from} → ${fixture.to}` : card.route,
      classCode: fixture?.classes?.[0]?.code ?? card.classCode,
      voiceTag: card.voiceTag,
      spanClass: card.spanClass,
    };
  });

  return (
    <section aria-label="Example plans" className="my-16">
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
          Sample journeys
        </h2>
        <span className="text-xs text-muted">Varying routes &amp; classes</span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {resolvedCards.map((card) => (
          <div
            key={card.number}
            className={`flex min-h-11 flex-col justify-between rounded-2xl bg-surface p-5 shadow-[var(--shadow-surface)] ${card.spanClass}`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted">
                  Illustrative
                </span>
                {card.voiceTag && (
                  <span className="inline-flex min-h-11 items-center rounded-full bg-canvas px-2.5 text-xs font-medium text-ink">
                    {card.voiceTag}
                  </span>
                )}
              </div>

              <div className="mt-3">
                <p className="text-xs font-semibold tabular-nums text-muted">{card.number}</p>
                <h3 className="text-base font-bold text-ink sm:text-lg">
                  {card.name}
                </h3>
              </div>

              <p className="mt-2 text-xs text-muted">{card.route}</p>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3">
              <span className="text-xs font-medium text-ink">Class {card.classCode}</span>
              <span className="inline-flex min-h-11 items-center text-xs font-medium text-clear">
                Tatkal ready
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
