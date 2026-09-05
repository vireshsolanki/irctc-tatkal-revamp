"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { add, format, parseISO } from "date-fns";
import { illustrativeBerth, savedPassengers } from "@/fixtures/trains";
import { AppHeader } from "@/components/brand/AppHeader";
import { SectionHeader } from "@/components/landing/SectionHeader";
import { apiBase, fetchPnr, fetchTrains, findClass, findTrain, stationCode, stationLabel } from "@/lib/contract";
import type { BookingStatus } from "@/lib/contract";
import { useBookingStore } from "@/lib/store";

function statusPill(status: BookingStatus): { label: string; className: string } {
  return status === "waitlisted"
    ? { label: "Waitlisted", className: "bg-caution text-chrome" }
    : { label: "Confirmed", className: "bg-clear text-chrome" };
}

export function PnrConfirmation({ id }: { id: string }) {
  const params = useSearchParams();
  const { lastBooking } = useBookingStore();
  const query = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrains() });
  const pnrQuery = useQuery({ queryKey: ["pnr", id], queryFn: () => fetchPnr(id), enabled: Boolean(apiBase) });
  const pnrData = apiBase ? pnrQuery.data : undefined;
  const train = findTrain(query.data?.trains ?? [], params.get("train") ?? pnrData?.trainId ?? lastBooking?.trainId) ?? query.data?.trains[0];
  if (!train) return <main data-ready="true" className="min-h-[100dvh] bg-canvas" />;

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
    <main data-ready="true" className="min-h-[100dvh] bg-canvas text-ink">
      <AppHeader epoch={bookedAt} backHref="/plans" backLabel="Your plans" />
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="max-w-3xl space-y-6">
          <SectionHeader compact eyebrow="Booked" title="Your reservation" />
          <article className="rounded-card border border-hairline bg-surface p-6 shadow-level-1 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-5 border-b border-hairline pb-6">
              <div>
                <p className="text-xs font-medium uppercase tracking-[.14em] text-muted">PNR number</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums tracking-wider text-ink">
                  {(pnrData?.pnr ?? id).toUpperCase()}
                </p>
              </div>
              <div className="flex flex-col items-start gap-2 sm:items-end">
                <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${pill.className}`}>
                  {pill.label}
                </span>
                <p className="text-xs text-muted">
                  Booked on <span className="font-medium text-ink">{format(bookedAt, "d MMM yyyy, HH:mm")}</span>
                </p>
              </div>
            </div>

            <div className="grid gap-6 border-b border-hairline py-7 md:grid-cols-[1fr_auto_1fr] md:items-center">
              <div>
                <p className="text-xs font-medium uppercase tracking-[.14em] text-muted">From</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-ink">
                  {stationLabel(fromName)} <span className="text-base font-normal text-muted">({stationCode(train, "from")})</span>
                </p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-muted">
                  {departureTime} · {format(departureDate, "d MMM")}
                </p>
              </div>
              <div className="text-center text-muted" aria-hidden="true">
                <span className="text-2xl">→</span>
                <p className="text-xs">{trainNumber} · {train.duration}</p>
              </div>
              <div className="md:text-right">
                <p className="text-xs font-medium uppercase tracking-[.14em] text-muted">To</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-ink">
                  {stationLabel(toName)} <span className="text-base font-normal text-muted">({stationCode(train, "to")})</span>
                </p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-muted">
                  {arrivalTime} · {format(arrivalDate, "d MMM")}
                </p>
              </div>
            </div>

            <div className="grid gap-5 py-6 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-[.14em] text-muted">Train</p>
                <p className="mt-1 font-bold text-ink">{trainName} · {trainNumber}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-[.14em] text-muted">Class / quota</p>
                <p className="mt-1 font-bold text-ink">{active.code} · {quota}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-[.14em] text-muted">Passengers</p>
                <p className="mt-1 font-bold text-ink">{count} adult{count > 1 ? "s" : ""}</p>
              </div>
            </div>

            <div className="border-t border-dashed border-hairline pt-6">
              <div className="rounded-control border border-hairline bg-canvas p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-ink">Passenger chart</p>
                  <p className={`text-sm font-bold ${status === "waitlisted" ? "text-caution" : "text-clear"}`}>
                    {status === "waitlisted" ? `WL · position ${waitlistPosition ?? "—"}` : `CNF / ${berth.coach} / ${berth.berth}`}
                  </p>
                </div>
                <div className="mt-4 space-y-3 border-t border-hairline pt-4 text-sm">
                  {passengers.map((passenger, index) => (
                    <div key={passenger.key} className="grid grid-cols-[auto_1fr_auto] gap-3">
                      <span className="font-bold text-muted">{index + 1}</span>
                      <span className="text-ink">{passenger.name} · {passenger.type}</span>
                      <span className="font-bold tabular-nums text-ink">₹{passenger.fare.toLocaleString("en-IN")}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <p className="mt-6 text-xs leading-5 text-muted">
              Carry a valid government ID during the journey. This reservation chart is your booking summary.
            </p>
          </article>
        </div>
      </div>
    </main>
  );
}

