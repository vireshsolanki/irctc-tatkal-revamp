"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "./Button";
import { BookingOptions } from "./BookingOptions";
import { BookingPassengers } from "./BookingPassengers";
import { BookingPayment } from "./BookingPayment";
import { paymentMethods, savedPassengers } from "@/fixtures/trains";
import { apiBase, armBooking, computeBeaconProof, fetchTrains, findClass, findTrain, submitBooking } from "@/lib/contract";
import type { BookingResult, Passenger } from "@/lib/contract";
import { useBookingStore } from "@/lib/store";

type BookingState = "ready" | "loading" | "error" | "success";

export function BookingForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { armedTrainId, armedClassCode, armedDate, armCredentials, setArmCredentials, setBooking } = useBookingStore();
  const forced = params.get("state");
  const [state, setState] = useState<BookingState>(forced === "loading" || forced === "error" || forced === "success" ? forced : "ready");
  const [result, setResult] = useState<BookingResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [passengers, setPassengers] = useState<Passenger[]>(savedPassengers);
  const query = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrains() });
  const train = findTrain(query.data?.trains ?? [], params.get("train") ?? armedTrainId) ?? query.data?.trains[0];
  const active = train ? findClass(train, params.get("class") ?? armedClassCode) : undefined;
  const date = params.get("date") ?? armedDate ?? active?.availability[0]?.date ?? "";

  async function confirm() {
    if (state === "loading" || !train || !active) return;
    setState("loading");
    setErrorMessage(null);
    try {
      let token: string | undefined;
      let proof: string | undefined;
      let idempotencyKey: string | undefined;
      if (apiBase) {
        let credentials = armCredentials;
        if (!credentials || credentials.expiresAt <= Date.now()) {
          const armed = await armBooking({ trainId: train.id, classCode: active.code, date });
          credentials = { token: armed.token, beacon: armed.beacon, expiresAt: armed.expiresAt };
          setArmCredentials(credentials);
        }
        idempotencyKey = crypto.randomUUID();
        proof = await computeBeaconProof(credentials.beacon, credentials.token, idempotencyKey);
        token = credentials.token;
      }
      const booking = await submitBooking({ trainId: train.id, classCode: active.code, date, passengers, paymentMethodId: paymentMethods[0].id, farePerPassenger: active.fare, fail: params.get("fail") === "1", token, proof, idempotencyKey });
      setResult(booking);
      setBooking(booking);
      setState("success");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The payment handoff did not finish.");
      setState("error");
    }
  }

  if (state === "success" && result?.status === "waitlisted") {
    return <BookingOutcome kind="waitlisted" position={result.waitlistPosition} onAction={() => router.push(`/waitlist?train=${result.trainId}&class=${result.classCode}&date=${result.date}`)} onSecondary={() => router.push(`/pnr/${result.pnr}?train=${result.trainId}&class=${result.classCode}&date=${result.date}`)} />;
  }
  if (state === "success" && result) return <BookingOutcome kind="success" onAction={() => router.push(`/pnr/${result.pnr}?train=${result.trainId}&class=${result.classCode}&date=${result.date}`)} />;
  if (state === "error") return <BookingOutcome kind="error" message={errorMessage ?? undefined} onAction={() => setState("ready")} />;

  return <form onSubmit={(event) => { event.preventDefault(); void confirm(); }} className="mx-auto grid max-w-6xl gap-5 px-5 py-7 pb-12 lg:grid-cols-[minmax(0,1fr)_22rem] lg:px-8">
    <div className="space-y-5">
      <BookingPassengers selected={passengers} available={savedPassengers.filter((passenger) => !passengers.some((chosen) => chosen.id === passenger.id))} onRemove={(passenger) => setPassengers((current) => current.filter((item) => item.id !== passenger.id))} onAdd={(passenger) => setPassengers((current) => [...current, passenger])} />
      <BookingOptions passengerCount={passengers.length} farePerPassenger={active?.fare ?? 0} quota="Tatkal" />
    </div>
    <aside className="h-fit space-y-5 lg:sticky lg:top-5"><BookingPayment /><div className="rounded-2xl bg-rail p-5 text-chrome shadow-[var(--shadow-surface)]"><p className="text-xs font-bold text-chrome/70">Ready room</p><p className="mt-2 text-lg font-extrabold">All set for 10:00</p><p className="mt-2 text-sm leading-6 text-chrome/70">{train && active ? `${train.name} · ${active.label}` : "Your booking"} — train, passengers, berth and payment are staged. One tap completes the handoff.</p><Button type="submit" tone="race" className="mt-5 w-full" disabled={state === "loading" || !train || !active}>{state === "loading" ? "Submitting your booking…" : "Confirm booking →"}</Button><p className="mt-3 text-center text-xs text-chrome/60">Fare locked · live just now</p></div></aside>
  </form>;
}

function BookingOutcome({ kind, position, message, onAction, onSecondary }: { kind: "success" | "error" | "waitlisted"; position?: number; message?: string; onAction: () => void; onSecondary?: () => void }) {
  const tone = kind === "success" ? "bg-clear/10 text-clear" : kind === "waitlisted" ? "bg-caution/10 text-caution" : "bg-held/10 text-held";
  const glyph = kind === "success" ? "✓" : kind === "waitlisted" ? "WL" : "!";
  const title = kind === "success" ? "Booking request received" : kind === "waitlisted" ? "You're on the waitlist" : "Booking could not be completed";
  const body = kind === "success" ? "Your confirmation is ready. Keep this PNR handy for the journey." : kind === "waitlisted" ? "Berths were not free for this Tatkal window. Your request is queued — track it for live position updates." : "The payment handoff did not finish. Your passengers and preferences are still saved.";
  const actionLabel = kind === "success" ? "View PNR →" : kind === "waitlisted" ? "Track waitlist →" : "Review booking";
  return <main className="mx-auto flex min-h-[60dvh] max-w-2xl items-center px-5 py-12"><section className="w-full rounded-2xl bg-surface p-7 text-center shadow-[var(--shadow-surface)] sm:p-10" role={kind === "error" ? "alert" : "status"}><div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-2xl font-extrabold ${tone}`} aria-hidden="true">{glyph}</div><h1 className="mt-5 text-2xl font-extrabold">{title}</h1><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted">{kind === "error" && message ? message : body}</p>{kind === "waitlisted" && position !== undefined && <p className="mt-4 text-lg font-bold tabular-nums">Position {position}</p>}<Button type="button" onClick={onAction} className="mt-7">{actionLabel}</Button>{kind === "waitlisted" && onSecondary && <button type="button" onClick={onSecondary} className="mt-4 block w-full text-sm font-bold text-muted hover:underline">View PNR instead</button>}</section></main>;
}
