"use client";

const berths = ["No preference", "Lower", "Middle", "Upper", "Side lower"];

export function BookingOptions({ passengerCount, farePerPassenger, quota }: { passengerCount: number; farePerPassenger: number; quota: string }) {
  return (
    <section aria-labelledby="options-title" className="rounded-2xl bg-surface p-5 shadow-[var(--shadow-surface)] sm:p-6">
      <p className="text-xs font-bold text-muted">Step 2</p><h2 id="options-title" className="mt-1 text-xl font-extrabold">Trip preferences</h2>
      <fieldset className="mt-5"><legend className="text-sm font-bold">Berth preference</legend><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {berths.map((berth, index) => <label key={berth} className="cursor-pointer"><input type="radio" name="berth" defaultChecked={index === 0} className="peer sr-only" /><span className="flex min-h-11 items-center justify-center rounded-xl bg-canvas px-3 py-3 text-sm font-bold text-muted peer-checked:bg-rail peer-checked:text-chrome peer-focus-visible:ring-2 peer-focus-visible:ring-saffron">{berth}</span></label>)}
      </div></fieldset>
      <div className="mt-6 rounded-xl bg-canvas p-4"><p className="text-sm font-bold">Fare summary</p><div className="mt-3 flex items-center justify-between text-sm"><span className="text-muted">{passengerCount} passenger{passengerCount > 1 ? "s" : ""} · {quota}</span><span className="text-xl font-extrabold tabular-nums">₹{(farePerPassenger * passengerCount).toLocaleString("en-IN")}</span></div><p className="mt-2 text-xs text-muted">Includes platform service charges. Final amount is locked before payment.</p></div>
    </section>
  );
}
