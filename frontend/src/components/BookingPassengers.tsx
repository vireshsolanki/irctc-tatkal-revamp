"use client";

import type { Passenger } from "@/lib/contract";

export function BookingPassengers({ selected, available, onRemove, onAdd }: {
  selected: Passenger[];
  available: Passenger[];
  onRemove: (passenger: Passenger) => void;
  onAdd: (passenger: Passenger) => void;
}) {
  return (
    <section aria-labelledby="passengers-title" className="rounded-2xl bg-surface p-5 shadow-[var(--shadow-surface)] sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div><p className="text-xs font-bold text-muted">Step 1</p><h2 id="passengers-title" className="mt-1 text-xl font-extrabold">Passengers</h2></div>
        <span className="rounded-full bg-canvas px-3 py-2 text-xs font-bold text-muted">{selected.length} of 6</span>
      </div>
      <div className="mt-5 space-y-3">
        {selected.map((passenger) => (
          <div key={passenger.id} className="flex min-h-14 items-center justify-between rounded-xl bg-canvas px-4 py-3">
            <div><p className="font-bold">{passenger.name}</p><p className="text-xs text-muted">{passenger.type} · {passenger.age} years</p></div>
            <button type="button" aria-label={`Remove ${passenger.name}`} onClick={() => onRemove(passenger)} className="min-h-11 min-w-11 rounded-lg px-2 text-sm font-bold text-muted hover:bg-surface focus-visible:ring-2 focus-visible:ring-saffron">Remove</button>
          </div>
        ))}
      </div>
      <button type="button" disabled={available.length === 0} onClick={() => onAdd(available[0])} className="mt-4 min-h-11 rounded-xl bg-canvas px-4 py-3 text-sm font-bold text-ink hover:bg-hairline focus-visible:ring-2 focus-visible:ring-saffron disabled:opacity-50">{available.length > 0 ? `+ Add ${available[0].name}` : "All saved passengers added"}</button>
      <p className="mt-3 text-xs leading-5 text-muted">Saved passengers are ready before Tatkal opens. No details are requested after the bell.</p>
    </section>
  );
}
