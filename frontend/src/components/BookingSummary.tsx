"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { BoardHeader } from "./BoardHeader";
import { fetchTrains, findClass, findTrain, stationCode } from "@/lib/contract";
import { useBookingStore } from "@/lib/store";

export function BookingSummary() {
  const params = useSearchParams();
  const { armedTrainId, armedClassCode, armedDate } = useBookingStore();
  const query = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrains() });
  const train = findTrain(query.data?.trains ?? [], params.get("train") ?? armedTrainId) ?? query.data?.trains[0];
  const active = train ? findClass(train, params.get("class") ?? armedClassCode) : undefined;
  const date = params.get("date") ?? armedDate ?? active?.availability[0]?.date ?? "";
  const dateLabel = date ? new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "";

  return (
    <header className="bg-rail text-chrome">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5 lg:px-8">
        <div>
          <p className="text-sm font-extrabold tracking-wide">Platform <span className="text-board">10</span></p>
          <p className="mt-1 text-xs text-chrome-muted">Your booking is assembled. Review once, then confirm.</p>
        </div>
        {train && active ? <div className="flex flex-wrap items-center gap-3 text-sm">
          <BoardHeader name={train.name} number={train.number} />
          <span className="text-chrome-muted">{stationCode(train, "from")} → {stationCode(train, "to")}</span>
          <span className="font-bold tabular-nums">{train.departure} → {train.arrival}</span>
          <span className="rounded-full bg-chrome/10 px-3 py-2 text-xs text-chrome/80">{dateLabel} · {active.label}</span>
        </div> : <p className="text-sm text-chrome-muted">Loading your booking…</p>}
      </div>
      <div className="h-0.5 bg-saffron" aria-hidden="true" />
    </header>
  );
}
