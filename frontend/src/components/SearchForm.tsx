"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button } from "./Button";
import { savedRoutes } from "@/fixtures/trains";

const travelClasses = [
  ["EA", "Anubhuti Class (EA)"],
  ["1A", "AC First Class (1A)"],
  ["EV", "Vistadome AC (EV)"],
  ["EC", "Exec. Chair Car (EC)"],
  ["2A", "AC 2 Tier (2A)"],
  ["FC", "First Class (FC)"],
  ["3A", "AC 3 Tier (3A)"],
  ["3E", "AC 3 Economy (3E)"],
  ["VC", "Vistadome Chair Car (VC)"],
  ["CC", "AC Chair car (CC)"],
  ["SL", "Sleeper (SL)"],
  ["VS", "Vistadome Non AC (VS)"],
  ["2S", "Second Sitting (2S)"],
] as const;

const travelOptions = [
  ["disability", "Person with disability concession"],
  ["flexible-date", "Flexible with date"],
  ["railway-pass", "Railway pass concession"],
] as const;

export function SearchForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [from, setFrom] = useState(params.get("from") ?? "");
  const [to, setTo] = useState(params.get("to") ?? "");
  const rawQuota = params.get("quota");
  const [quota, setQuota] = useState(() => (rawQuota === "General" ? "GN" : (rawQuota ?? "Tatkal")));
  const [classCode, setClassCode] = useState(params.get("class") ?? "");
  const [options, setOptions] = useState(() => (params.get("options") ?? "").split(",").filter(Boolean));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!from || !to) return;
    const query = new URLSearchParams({ from, to, quota });
    if (classCode) query.set("class", classCode);
    if (options.length) query.set("options", options.join(","));
    router.push(`/plan/new?${query.toString()}`);
  }

  function chooseRoute(route: (typeof savedRoutes)[number]) {
    setFrom(route.from);
    setTo(route.to);
  }

  function toggleOption(option: string) {
    setOptions((current) => current.includes(option) ? current.filter((item) => item !== option) : [...current, option]);
  }

  return (
    <section className="mt-8 rounded-card border border-hairline bg-surface p-5 shadow-level-1 sm:p-7">
      <form onSubmit={submit} className="space-y-5" aria-label="Search trains">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-ink">From
            <input required value={from} onChange={(event) => setFrom(event.target.value.toUpperCase())} placeholder="Station code or name" className="mt-2 min-h-11 w-full rounded-control border border-hairline bg-canvas px-4 text-sm text-ink placeholder:text-muted transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-saffron" />
          </label>
          <label className="text-sm font-medium text-ink">To
            <input required value={to} onChange={(event) => setTo(event.target.value.toUpperCase())} placeholder="Station code or name" className="mt-2 min-h-11 w-full rounded-control border border-hairline bg-canvas px-4 text-sm text-ink placeholder:text-muted transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-saffron" />
          </label>
          <label className="text-sm font-medium text-ink">Quota
            <select value={quota} onChange={(event) => setQuota(event.target.value)} className="mt-2 min-h-11 w-full rounded-control border border-hairline bg-canvas px-4 text-sm text-ink transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-saffron">
              <option value="Tatkal">Tatkal</option>
              <option value="GN">General (GN)</option>
              <option value="Premium Tatkal">Premium Tatkal</option>
            </select>
          </label>
          <label className="text-sm font-medium text-ink">All classes
            <select value={classCode} onChange={(event) => setClassCode(event.target.value)} className="mt-2 min-h-11 w-full rounded-control border border-hairline bg-canvas px-4 text-sm text-ink transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-saffron">
              <option value="">All Classes</option>
              {travelClasses.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-ink">Travel options</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {travelOptions.map(([id, label]) => <label key={id} className="flex min-h-11 items-center gap-3 rounded-control border border-hairline bg-canvas px-3 text-sm font-medium text-ink">
              <input type="checkbox" checked={options.includes(id)} onChange={() => toggleOption(id)} className="size-4 accent-saffron" />
              {label}
            </label>)}
          </div>
        </fieldset>
        <div>
          <p className="mb-2 text-xs font-medium text-muted">Saved routes</p>
          <div className="flex flex-wrap gap-2">
            {savedRoutes.map((route) => <button key={route.label} type="button" onClick={() => chooseRoute(route)} className="min-h-11 rounded-full border border-hairline bg-canvas px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-rail hover:text-chrome focus:outline-none focus:ring-2 focus:ring-saffron">{route.label}</button>)}
          </div>
        </div>
        <Button type="submit" tone="primary" className="w-full sm:w-auto">Search trains →</Button>
      </form>
    </section>
  );
}
