"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { add, format, parseISO } from "date-fns";
import { illustrativeBerth, savedPassengers } from "@/fixtures/trains";
import { AppHeader } from "@/components/brand/AppHeader";
import { SectionHeader } from "@/components/landing/SectionHeader";
import { apiBase, fetchPnr, fetchTrains, findClass, findTrain, stationCode, stationLabel } from "@/lib/contract";
import type { BookingStatus } from "@/lib/contract";
import type { GroupBooking } from "@/lib/group";
import { useBookingStore } from "@/lib/store";

function statusPill(status: BookingStatus): { label: string; className: string } {
  return status === "waitlisted"
    ? { label: "Waitlisted", className: "bg-caution text-chrome" }
    : { label: "Confirmed", className: "bg-clear text-chrome" };
}

function stampIST(epoch: number | string | Date): string {
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(epoch)) + " IST"
  );
}

function formatPassengerSummary(passengers: Array<{ type?: string }>, count: number): string {
  if (!passengers.length) return count === 1 ? "1 passenger" : `${count} passengers`;
  const counts = new Map<string, number>();
  for (const p of passengers) {
    const raw = (p.type || "").trim();
    if (!raw) continue;
    counts.set(raw, (counts.get(raw) ?? 0) + 1);
  }
  if (!counts.size) return count === 1 ? "1 passenger" : `${count} passengers`;
  return Array.from(counts.entries())
    .map(([type, n]) => {
      const lower = type.toLowerCase();
      const label = n === 1 ? lower : lower === "child" ? "children" : lower.endsWith("s") ? lower : `${lower}s`;
      return `${n} ${label}`;
    })
    .join(" · ");
}

export function PnrConfirmation({ id }: { id: string }) {
  const params = useSearchParams();
  const { lastBooking, lastGroup } = useBookingStore();
  const query = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrains() });
  const pnrQuery = useQuery({ queryKey: ["pnr", id], queryFn: () => fetchPnr(id), enabled: Boolean(apiBase) });
  const pnrData = apiBase ? pnrQuery.data : undefined;
  const group: GroupBooking | null = lastGroup && lastGroup.members.some((member) => member.result?.pnr?.toUpperCase() === id.toUpperCase()) ? lastGroup : null;
  const train = findTrain(query.data?.trains ?? [], params.get("train") ?? pnrData?.trainId ?? lastBooking?.trainId) ?? query.data?.trains[0];
  if (!train) return <main data-ready="true" className="min-h-[100dvh] bg-canvas" />;

  const active = findClass(train, pnrData?.classCode ?? params.get("class") ?? lastBooking?.classCode);
  const date = pnrData?.date ?? params.get("date") ?? lastBooking?.date ?? active.availability[0].date;
  const boarding = train.schedule.find((station) => station.name.toUpperCase() === train.from.toUpperCase()) ?? train.schedule[0];
  const alighting = train.schedule.find((station) => station.name.toUpperCase() === train.to.toUpperCase()) ?? train.schedule[train.schedule.length - 1];
  const departureDate = parseISO(date);
  const arrivalDate = add(departureDate, { days: alighting.dayOffset - boarding.dayOffset });
  const count = group?.members.length ?? pnrData?.passengers.length ?? lastBooking?.passengerCount ?? savedPassengers.length;
  const farePerPassenger = pnrData ? undefined : Math.round((lastBooking?.fare ?? active.fare * count) / count);
  const passengers = group?.members.map((member) => ({ key: member.passenger.id, name: member.passenger.name, type: member.passenger.type, fare: member.result?.fare ?? farePerPassenger ?? 0 }))
    ?? pnrData?.passengers.map((passenger, index) => ({ key: `${index}`, name: passenger.name, type: passenger.type, fare: passenger.fare }))
    ?? savedPassengers.slice(0, count).map((passenger) => ({ key: passenger.id, name: passenger.name, type: passenger.type, fare: farePerPassenger ?? 0 }));
  const berth = group?.members.find((member) => member.status === "confirmed")?.result
    ? { coach: group.members.find((member) => member.status === "confirmed")?.result?.coach ?? "", berth: group.members.find((member) => member.status === "confirmed")?.result?.berth ?? 0 }
    : pnrData ? { coach: pnrData.coach, berth: pnrData.berth } : lastBooking ? { coach: lastBooking.coach, berth: lastBooking.berth } : illustrativeBerth;
  const quota = pnrData?.quota ?? lastBooking?.quota ?? "Tatkal";
  const bookedAt = pnrData?.bookedAt ?? lastBooking?.bookedAt ?? query.data?.generatedAt ?? departureDate.getTime();
  const status: BookingStatus = group ? (group.state === "waitlisted" ? "waitlisted" : "confirmed") : pnrData?.status ?? lastBooking?.status ?? "confirmed";
  const waitlistPosition = pnrData?.waitlistPosition ?? lastBooking?.waitlistPosition;
  const groupConfirmedCount = group?.members.filter((member) => member.status === "confirmed").length ?? 0;
  const groupPill = group
    ? { label: group.state === "partial" ? `Confirmed ${groupConfirmedCount} of ${group.members.length}` : group.state === "waitlisted" ? "Waitlisted" : "Confirmed", className: group.state === "waitlisted" || group.state === "partial" ? "bg-caution text-chrome" : "bg-clear text-chrome" }
    : null;
  const pill = groupPill ?? statusPill(status);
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
        <div className="mx-auto max-w-3xl space-y-6">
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
                  {status === "waitlisted" ? "Waitlisted at" : "Confirmed at"}{" "}
                  <span className="font-medium text-ink">{stampIST(bookedAt)}</span>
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
                <p className="mt-1 font-bold text-ink">{formatPassengerSummary(passengers, count)}</p>
              </div>
            </div>

            <div className="border-t border-dashed border-hairline pt-6">
              <div className="rounded-control border border-hairline bg-canvas p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-ink">Passenger chart</p>
                  <p className={`text-sm font-bold ${status === "waitlisted" ? "text-caution" : "text-clear"}`}>
                    {group
                      ? group.state === "partial"
                        ? `Confirmed ${groupConfirmedCount} of ${group.members.length}`
                        : group.state === "waitlisted"
                          ? "Waitlisted"
                          : "Confirmed"
                      : status === "waitlisted" ? `WL · position ${waitlistPosition ?? "—"}` : `CNF / ${berth.coach} / ${berth.berth}`}
                  </p>
                </div>
                <div className="mt-4 space-y-3 border-t border-hairline pt-4 text-sm">
                  {group
                    ? group.members.map((member, index) => {
                        const memberResult = member.result;
                        const memberStatus = member.status === "confirmed"
                          ? `CNF · ${memberResult?.coach ?? "—"}/${memberResult?.berth ?? "—"}`
                          : member.status === "waitlisted"
                            ? `WL · ${member.waitlistPosition ?? memberResult?.waitlistPosition ?? "—"}`
                            : "Not allocated";
                        const memberStatusClass = member.status === "confirmed" ? "bg-clear/10 text-clear" : member.status === "waitlisted" ? "bg-caution/10 text-caution" : "bg-held/10 text-held";
                        return (
                          <div key={member.passenger.id} className="flex flex-wrap items-center gap-3">
                            <span className="font-bold text-muted">{index + 1}</span>
                            <span className="min-w-[10rem] flex-1 text-ink">{member.passenger.name} · {member.passenger.type}</span>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${memberStatusClass}`}>{memberStatus}</span>
                            <span className="font-mono text-sm tabular-nums text-ink">{memberResult?.pnr ?? "—"}</span>
                            <span className="font-bold tabular-nums text-ink">₹{(memberResult?.fare ?? 0).toLocaleString("en-IN")}</span>
                          </div>
                        );
                      })
                    : passengers.map((passenger, index) => (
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
              Tatkal quota · the fare includes the Tatkal charge and is non-refundable on cancellation. Carry a valid photo ID for every passenger above — it is checked against this PNR on board.
            </p>
          </article>
        </div>
      </div>
    </main>
  );
}

