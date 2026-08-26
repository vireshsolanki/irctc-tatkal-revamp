"use client";
export type Outcome = "best" | "earliest" | "cheapest";
export function OutcomeTabs({ selected, onChange, values }: { selected: Outcome; onChange: (outcome: Outcome) => void; values: { best?: string; earliest?: string; cheapest?: string } }) {
  const outcomes: Array<{ id: Outcome; label: string; value?: string }> = [{ id: "best", label: "Best chance", value: values.best }, { id: "earliest", label: "Earliest", value: values.earliest }, { id: "cheapest", label: "Cheapest", value: values.cheapest }];
  return <div className="grid overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-surface)] sm:grid-cols-3">{outcomes.map((outcome) => <button key={outcome.id} onClick={() => onChange(outcome.id)} aria-pressed={selected === outcome.id} className={`min-h-16 px-4 text-left ${selected === outcome.id ? "bg-rail text-chrome" : "border-r border-hairline text-ink"}`}><span className="block text-[13px] font-medium opacity-70">{outcome.label}</span><strong className="text-2xl font-extrabold tabular-nums">{outcome.value ?? "—"}</strong></button>)}</div>;
}
