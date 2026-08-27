"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { add, format, parseISO } from "date-fns";
import { illustrativeBerth, savedPassengers } from "@/fixtures/trains";
import { apiBase, fetchPnr, fetchTrains, findClass, findTrain, stationCode, stationLabel } from "@/lib/contract";
import type { BookingStatus } from "@/lib/contract";
import { useBookingStore } from "@/lib/store";

function statusPill(status: BookingStatus): { label: string; className: string } {
  return status === "waitlisted" ? { label: "Waitlisted", className: "bg-caution" } : { label: "Confirmed", className: "bg-clear" };
}

export function PnrConfirmation({ id }: { id: string }) {
  const params = useSearchParams();
  const { lastBooking } = useBookingStore();
  const query = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrains() });
  const pnrQuery = useQuery({ queryKey: ["pnr", id], queryFn: () => fetchPnr(id), enabled: Boolean(apiBase) });
  const pnrData = apiBase ? pnrQuery.data : undefined;
  const train = findTrain(query.data?.trains ?? [], params.get("train") ?? pnrData?.trainId ?? lastBooking?.trainId) ?? query.data?.trains[0];
  if (!train) return <main className="min-h-[100dvh] bg-canvas" />;

  const active = findClass(train, pnrData?.classCode ?? params.get("class") ?? lastBooking?.classCode);
  const date = pnrData?.date ?? params.get("date") ?? lastBooking?.date ?? active.availability[0].date;
  const boarding = train.schedule.find((station) => station.name.toUpperCase() === train.from.toUpperCase()) ?? train.schedule[0];
  const alighting = train.schedule.find((station) => station.name.toUpperCase() === train.to.toUpperCase()) ?? train.schedule[train.schedule.length - 1];
  const departureDate = parseISO(date);
  const arrivalDate = add(departureDate, { days: alighting.dayOffset - boarding.dayOffset });
  const count = pnrData?.passengers.length ?? lastBooking?.passengerCount ?? savedPassengers.length;
  const farePerPassenger = pnrData ? undefined : Math.round((lastBooking?.fare ?? active.fare * count) / count);
  const passengers = pnrData?.passengers.map((passenger, index) => ({ key: `${index}`, name: passenger.name, type: passenger.type, fare: passenger.fare }))
    ?? savedPassengers.slice(0, count).map((passenger) => ({ key: passenger.id, name: passenger.name, type: passenger.type, fare: farePerPassenger ?? 0 }));
  const berth = pnrData ? { coach: pnrData.coach, berth: pnrData.berth } : lastBooking ? { coach: lastBooking.coach, berth: lastBooking.berth } : illustrativeBerth;
  const quota = pnrData?.quota ?? lastBooking?.quota ?? "Tatkal";
  const bookedAt = pnrData?.bookedAt ?? lastBooking?.bookedAt ?? query.data?.generatedAt ?? departureDate.getTime();
  const status: BookingStatus = pnrData?.status ?? lastBooking?.status ?? "confirmed";
  const waitlistPosition = pnrData?.waitlistPosition ?? lastBooking?.waitlistPosition;
  const pill = statusPill(status);
  const trainName = pnrData?.trainName ?? train.name;
  const trainNumber = pnrData?.trainNumber ?? train.number;
  const fromName = pnrData?.from ?? train.from;
  const toName = pnrData?.to ?? train.to;
  const departureTime = pnrData?.departure ?? train.departure;
  const arrivalTime = pnrData?.arrival ?? train.arrival;

  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas px-4 py-8 text-ink sm:px-8">
      <div className="mx-auto max-w-4xl">
        <header className="flex items-start justify-between bg-rail px-6 py-5 text-chrome sm:px-8">
          <div><p className="text-sm font-bold tracking-wide">PLATFORM <span className="text-board">10</span></p><p className="mt-1 text-sm text-chrome-muted">Reservation chart</p></div>
          <span className={`rounded-full px-3 py-2 text-xs font-bold text-chrome ${pill.className}`}>{pill.label}</span>
        </header>
        <section className="bg-surface p-6 shadow-[var(--shadow-surface)] sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-5 border-b border-hairline pb-6">
            <div><p className="text-sm font-medium text-muted">PNR number</p><p className="mt-1 font-mono text-2xl font-bold tracking-wider">{(pnrData?.pnr ?? id).toUpperCase()}</p></div>
            <div className="text-left sm:text-right"><p className="text-sm font-medium text-muted">Booked on</p><p className="mt-1 text-base font-bold">{format(bookedAt, "d MMM yyyy, HH:mm")}</p></div>
          </div>
          <div className="grid gap-6 border-b border-hairline py-7 md:grid-cols-[1fr_auto_1fr] md:items-center">
            <div><p className="text-xs font-medium text-muted">From</p><p className="mt-1 text-2xl font-extrabold">{stationLabel(fromName)} <span className="text-base font-medium text-muted">({stationCode(train, "from")})</span></p><p className="mt-1 font-mono text-lg font-bold">{departureTime} · {format(departureDate, "d MMM")}</p></div>
            <div className="text-center text-muted" aria-hidden="true"><span className="text-2xl">→</span><p className="text-xs">{trainNumber} · {train.duration}</p></div>
            <div className="md:text-right"><p className="text-xs font-medium text-muted">To</p><p className="mt-1 text-2xl font-extrabold">{stationLabel(toName)} <span className="text-base font-medium text-muted">({stationCode(train, "to")})</span></p><p className="mt-1 font-mono text-lg font-bold">{arrivalTime} · {format(arrivalDate, "d MMM")}</p></div>
          </div>
          <div className="grid gap-5 border-b border-hairline py-6 sm:grid-cols-3"><div><p className="text-xs text-muted">Train</p><p className="mt-1 font-bold">{trainName} · {trainNumber}</p></div><div><p className="text-xs text-muted">Class / quota</p><p className="mt-1 font-bold">{active.code} · {quota}</p></div><div><p className="text-xs text-muted">Passengers</p><p className="mt-1 font-bold">{count} adult{count > 1 ? "s" : ""}</p></div></div>
          <div className="mt-6 rounded-xl bg-canvas p-5"><div className="flex items-center justify-between"><p className="text-sm font-bold">Passenger chart</p><p className={`text-sm font-bold ${status === "waitlisted" ? "text-caution" : "text-clear"}`}>{status === "waitlisted" ? `WL · position ${waitlistPosition ?? "—"}` : `CNF / ${berth.coach} / ${berth.berth}`}</p></div><div className="mt-4 space-y-3 border-t border-hairline pt-4 text-sm">{passengers.map((passenger, index) => <div key={passenger.key} className="grid grid-cols-[auto_1fr_auto] gap-3"><span className="font-bold">{index + 1}</span><span>{passenger.name} · {passenger.type}</span><span className="font-bold tabular-nums">₹{passenger.fare.toLocaleString("en-IN")}</span></div>)}</div></div>
          <p className="mt-6 text-xs leading-5 text-muted">Carry a valid government ID during the journey. This reservation chart is your booking summary.</p>
        </section>
      </div>
    </main>
  );
}
