"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { OutcomeTabs, type Outcome } from "./OutcomeTabs";
import { ScheduleModal } from "./ScheduleModal";
import { Skeleton } from "./Skeleton";
import { TrainRow } from "./TrainRow";
import { useBookingStore } from "@/lib/store";
import { fetchTrains, findClass, findTrain, stationLabel } from "@/lib/contract";
import type { AvailabilityDay, Train } from "@/lib/contract";
import "./train-results.css";

const FILTER_NIGHT = "night";
const FILTER_AC3 = "ac3";
const stateRank: Record<AvailabilityDay["state"], number> = { AVL: 0, RAC: 1, WL: 2, CLOSED: 3 };
const waitNumber = (value: string) => Number(value.replace(/\D+/g, "")) || 0;
const departureHour = (train: Train) => Number(train.departure.slice(0, 2));
const minFare = (train: Train) => Math.min(...train.classes.map((item) => item.fare));
const weekBest = (train: Train, classCode: string | null) => Math.max(...findClass(train, classCode).availability.map((day) => day.confirmChance ?? -1));

export function TrainResults() {
  const router = useRouter();
  const params = useSearchParams();
  const { arm } = useBookingStore();
  const sort = (params.get("sort") ?? "best") as Outcome;
  const classCode = params.get("class");
  const selectedFilters = (params.get("filters") ?? "").split(",").filter(Boolean);
  const query = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrains(params.toString()) });

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    router.replace(`/trains?${next}`);
  };
  const toggleFilter = (filter: string) => { const next = selectedFilters.includes(filter) ? selectedFilters.filter((item) => item !== filter) : [...selectedFilters, filter]; setParam("filters", next.join(",")); };

  if (query.isLoading) return <section className="results-list"><Skeleton className="results-skeleton" /><Skeleton className="results-skeleton" /></section>;
  if (query.isError) return <section data-ready="true" className="results-empty"><h2>Availability could not be loaded.</h2><p>Your search is still here. Check your connection, then try again.</p><Button onClick={() => query.refetch()}>Try again</Button></section>;
  if (!query.data) return null;

  const { trains, generatedAt } = query.data;
  const date = params.get("date") ?? trains[0]?.classes[0]?.availability[0]?.date ?? "";
  const fromName = stationLabel(params.get("from") ?? trains[0]?.from ?? "");
  const toName = stationLabel(params.get("to") ?? trains[0]?.to ?? "");
  const quota = params.get("quota") ?? "General";
  const dateLabel = date ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : "";

  const nightCount = trains.filter((train) => departureHour(train) >= 18).length;
  const acDays = trains.flatMap((train) => train.classes.filter((item) => item.code === "3A").flatMap((item) => item.availability.filter((day) => day.date === date)));
  const acDay = [...acDays].sort((a, b) => stateRank[a.state] - stateRank[b.state] || waitNumber(a.value) - waitNumber(b.value))[0];
  const chips = [
    ...(nightCount > 0 ? [{ id: FILTER_NIGHT, label: `Night 18–24 · ${nightCount} train${nightCount > 1 ? "s" : ""}` }] : []),
    ...(acDay ? [{ id: FILTER_AC3, label: `AC 3-Tier · from ${acDay.state === "CLOSED" ? "not open yet" : acDay.value}` }] : []),
  ];
  const visible = trains.filter((train) => (!selectedFilters.includes(FILTER_NIGHT) || departureHour(train) >= 18) && (!selectedFilters.includes(FILTER_AC3) || train.classes.some((item) => item.code === "3A")));
  const sorted = [...visible].sort(sort === "earliest" ? (a, b) => a.departure.localeCompare(b.departure) : sort === "cheapest" ? (a, b) => minFare(a) - minFare(b) : (a, b) => weekBest(b, classCode) - weekBest(a, classCode));
  const outcomes = sorted.length ? {
    best: `~${Math.max(...sorted.map((train) => weekBest(train, classCode)))}%`,
    earliest: sorted.reduce((earliest, train) => train.departure < earliest ? train.departure : earliest, sorted[0].departure),
    cheapest: `₹${Math.min(...sorted.map(minFare)).toLocaleString("en-IN")}`,
  } : {};

  const goReady = (train: Train) => { const code = findClass(train, classCode).code; arm(train.id, code, date); router.push(`/ready?train=${train.id}&class=${code}&date=${date}`); };
  const scheduleTrain = findTrain(trains, params.get("schedule"));

  return <main data-ready="true" className="results-page">
    <section className="chrome">
      <div className="chrome-inner"><Link className="brand" href="/">Platform <span>10</span></Link><p>{fromName} → {toName} · {dateLabel} · {quota}</p><Link className="clock-link" href="/ready">Ready Room</Link></div>
      <div className="progress-label">{query.isFetching ? "Checking availability · 7 days" : ""}</div>
    </section>
    {sorted.length === 0 ? <section className="results-empty"><h2>{selectedFilters.length ? "No trains fit these filters." : "No trains found for this route yet."}</h2><p>{selectedFilters.length ? "Clear a filter to see the full week of departures." : "Try a nearby pair of stations — your date and quota stay with the search."}</p>{selectedFilters.length ? <Button onClick={() => setParam("filters", "")}>Clear filters</Button> : <Button onClick={() => router.push("/")}>Change search</Button>}</section> : <div className="results-layout"><section>
      <header className="results-heading"><p>{fromName} → {toName} · {dateLabel}</p><h1>Trains for your Tatkal race</h1></header>
      <div className="filter-row">{chips.map((chip) => <Chip key={chip.id} selected={selectedFilters.includes(chip.id)} onClick={() => toggleFilter(chip.id)}>{chip.label}</Chip>)}{selectedFilters.length > 0 && <button className="clear-filter" onClick={() => setParam("filters", "")}>Clear · {selectedFilters.length}</button>}</div>
      <p className="filter-caption">{selectedFilters.length ? "Filters are shaping these results." : "Showing all departure times"}</p>
      <OutcomeTabs selected={sort} onChange={(value) => setParam("sort", value)} values={outcomes} />
      {sorted.map((train) => <TrainRow key={train.id} train={train} date={date} classCode={classCode} generatedAt={generatedAt} onDate={(value) => setParam("date", value)} onClass={(code) => setParam("class", code)} onSchedule={(id) => { const next = new URLSearchParams(params); next.set("schedule", id); router.push(`/trains?${next}`); }} onArm={goReady} />)}
    </section><aside className="ready-dock"><p className="dock-kicker">Ready Room</p><h2>One tap at 10:00</h2><p>Arm this train now. Your date and class stay ready through login.</p><Button onClick={() => goReady(sorted[0])}>Prepare →</Button></aside></div>}
    {scheduleTrain && <ScheduleModal train={scheduleTrain} />}
  </main>;
}
