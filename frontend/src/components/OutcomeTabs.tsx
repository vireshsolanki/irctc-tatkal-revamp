"use client";

export type Outcome = "best" | "earliest" | "cheapest";

export function OutcomeTabs({
  selected,
  onChange,
  values,
}: {
  selected: Outcome;
  onChange: (outcome: Outcome) => void;
  values: { best?: string; earliest?: string; cheapest?: string };
}) {
  const outcomes: Array<{ id: Outcome; label: string; value?: string }> = [
    { id: "best", label: "Best chance", value: values.best },
    { id: "earliest", label: "Earliest", value: values.earliest },
    { id: "cheapest", label: "Cheapest", value: values.cheapest },
  ];

  return (
    <div className="grid overflow-hidden rounded-card border border-hairline bg-surface shadow-level-1 sm:grid-cols-3">
      {outcomes.map((outcome) => (
        <button
          key={outcome.id}
          onClick={() => onChange(outcome.id)}
          aria-pressed={selected === outcome.id}
          className={`min-h-16 px-4 py-3 text-left transition-colors duration-150 ease-out-quint focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron ${
            selected === outcome.id
              ? "bg-rail text-chrome"
              : "border-r border-hairline text-ink hover:bg-canvas last:border-0"
          }`}
        >
          <span className="block text-xs font-medium opacity-70">{outcome.label}</span>
          <strong className="text-2xl font-extrabold tabular-nums">{outcome.value ?? "—"}</strong>
        </button>
      ))}
    </div>
  );
}

