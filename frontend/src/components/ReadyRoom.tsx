"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, ChevronLeft, Clock3, LockKeyhole, ShieldCheck, UserRound, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { paymentMethods, savedPassengers } from "@/fixtures/trains";
import { apiBase, armBooking, fetchTatkalWindow, fetchTrains, fetchWalletBalance, findClass, findTrain, stationCode } from "@/lib/contract";
import type { SessionState, TatkalWindowResponse } from "@/lib/contract";
import { useServerClock, useSessionHeartbeat } from "@/lib/session";
import { useBookingStore } from "@/lib/store";

type ReadyState = "armed" | "empty" | "session-expired" | "refreshing";

type ReadyRoomProps = { initialEpoch: number; state: string; frozenNow?: string; trainId?: string; classCode?: string; date?: string };

function formatClock(epoch: number) {
  return new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date(epoch));
}

function raceEpochOf(epoch: number): number {
 const race = new Date(epoch);
  race.setHours(10, 0, 0, 0);
  return race.getTime();
}

function secondsUntil(targetEpoch: number, epoch: number) {
  return Math.max(0, Math.floor((targetEpoch - epoch) / 1000));
}

function countdown(value: number) {
  const days = Math.floor(value / 86_400);
  const hours = Math.floor((value % 86_400) / 3_600);
  const minutes = Math.floor((value % 3_600) / 60).toString().padStart(2, "0");
  const seconds = (value % 60).toString().padStart(2, "0");
  if (days > 0) {
    return `${days}d ${hours.toString().padStart(2, "0")}h`;
  }
  return `${hours.toString().padStart(2, "0")}:${minutes}:${seconds}`;
}

function mapSessionState(sessionState: SessionState): ReadyState {
  if (sessionState === "expired") return "session-expired";
  if (sessionState === "refreshing") return "refreshing";
  return "armed";
}

export function ReadyRoom({ initialEpoch, state, frozenNow, trainId, classCode, date }: ReadyRoomProps) {
  const router = useRouter();
  const epoch = useServerClock(initialEpoch, frozenNow);
  const [fired, setFired] = useState(false);
  const forced = (state === "empty" || state === "session-expired" || state === "refreshing" ? state : "armed") as ReadyState;
  const forcedSession = state === "session-expired" || state === "refreshing" ? (state as ReadyState) : undefined;
  const [manualSession, setManualSession] = useState<ReadyState | null>(null);
  const heartbeat = useSessionHeartbeat(raceEpochOf(epoch), epoch);
  const session: ReadyState = manualSession ?? forcedSession ?? mapSessionState(heartbeat.state);
  const { armedTrainId, armedClassCode, armedDate, armCredentials, setArmCredentials, setIntent } = useBookingStore();
  const query = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrains() });

  const train = findTrain(query.data?.trains ?? [], trainId ?? armedTrainId) ?? query.data?.trains[0];
  const active = train ? findClass(train, classCode ?? armedClassCode) : undefined;
  const journeyDate = date ?? armedDate ?? active?.availability[0]?.date ?? "";
  const windowQuery = useQuery({
    queryKey: ["tatkal-window", train?.id, active?.code, journeyDate],
    queryFn: () => fetchTatkalWindow(train!.id, active!.code, journeyDate),
    enabled: Boolean(apiBase && train && active && journeyDate),
    retry: false,
  });
  const walletQuery = useQuery({
    queryKey: ["wallet-balance"],
    queryFn: () => fetchWalletBalance(),
    enabled: Boolean(apiBase),
    retry: false,
  });
  const fallbackWindow = deriveWindow(train?.id ?? "", active?.code ?? "", journeyDate, epoch);
  const resolvedWindow = windowQuery.data ?? fallbackWindow;
  const raceEpoch = resolvedWindow?.opensAt ?? raceEpochOf(epoch);
  const seconds = secondsUntil(raceEpoch, epoch);
  const raceOpen = (resolvedWindow?.state === "open") || seconds === 0 || fired;
  const dateLabel = journeyDate ? new Date(`${journeyDate}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "";
  const payment = paymentMethods[0];
  const wallet = walletQuery.data ?? demoWallet();
  const walletLabel = `₹${(wallet.availablePaise / 100).toLocaleString("en-IN")} ready`;
  const windowLabel = describeReadyWindow(resolvedWindow);

  useEffect(() => {
    router.prefetch("/book");
  }, [router]);

  useEffect(() => {
    if (!apiBase || !train || !active || !journeyDate) return;
    if (resolvedWindow?.state === "closed") return;
    if (armCredentials && armCredentials.expiresAt > Date.now()) return;
    armBooking({ trainId: train.id, classCode: active.code, date: journeyDate })
      .then((credentials) => setArmCredentials({ token: credentials.token, beacon: credentials.beacon, expiresAt: credentials.expiresAt }))
      .catch(() => {});
  }, [journeyDate, active, armCredentials, resolvedWindow?.state, setArmCredentials, train]);

  function fireBooking() {
    if (!raceOpen || session === "session-expired" || !train || !active) return;
    setFired(true);
    setIntent({ action: "book", trainId: train.id, classCode: active.code, date: journeyDate });
    router.push(`/book?source=ready&train=${train.id}&class=${active.code}&date=${journeyDate}`);
  }

  if (!train || !active) return <main className="min-h-[100dvh] bg-canvas" />;

  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas text-ink">
      <header className="bg-rail text-chrome">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <div className="flex items-center gap-3">
            <button aria-label="Back to train results" onClick={() => router.push("/trains")} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-chrome-muted transition hover:bg-chrome/10"><ChevronLeft size={22} /></button>
            <div><p className="text-sm font-bold tracking-wide">Platform <span className="text-board">10</span></p><p className="text-xs text-chrome-muted">Ready Room</p></div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 text-xs text-chrome-muted sm:flex"><span className={`h-2 w-2 rounded-full ${session === "session-expired" ? "bg-held" : session === "refreshing" ? "bg-caution" : "bg-clear"}`} />{session === "session-expired" ? "Expired" : session === "refreshing" ? "Refreshing" : "Session warm"}</span>
            <time dateTime={new Date(epoch).toISOString()} className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 font-mono text-sm tabular-nums ${seconds <= 60 ? "border-saffron text-saffron" : "border-chrome/40 text-chrome"}`}><Clock3 size={16} />{formatClock(epoch)}</time>
          </div>
        </div>
        <div className="h-0.5 bg-saffron/80" />
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-8 sm:px-8 lg:grid-cols-[1fr_22rem] lg:py-12">
        <section>
          <div className="mb-8 flex items-end justify-between gap-4"><div><p className="mb-2 text-sm font-medium text-muted">One tap when the window opens</p><h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Your seat is staged.</h1></div><Zap className="hidden text-saffron sm:block" size={32} /></div>
          <div className={`rounded-2xl bg-surface p-6 shadow-[var(--shadow-surface)] sm:p-8 ${forced === "armed" ? "border-2 border-saffron/80" : ""}`}>
            <div className="flex flex-wrap items-center justify-between gap-3"><span className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-bold ${forced === "armed" ? "bg-saffron/10 text-saffron" : "bg-canvas text-muted"}`}><span className={`h-2 w-2 rounded-full ${forced === "armed" ? "bg-saffron" : "bg-muted"}`} />{forced === "armed" ? "Armed for Tatkal" : "Not armed yet"}</span><span className="text-sm text-muted">{windowLabel}</span></div>
            <div className="mt-8 flex items-end gap-4"><span className="text-6xl font-extrabold tabular-nums tracking-tight sm:text-7xl">{raceOpen ? "00:00:00" : countdown(seconds)}</span><span className="mb-2 text-sm font-medium text-muted">until Tatkal opens</span></div>
            <p className="mt-4 max-w-lg text-base leading-7 text-muted">Everything needed for this booking is ready before the Tatkal opening time. Keep RailwayCoins funded and stay here for the one-tap handoff.</p>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-surface p-5 shadow-[var(--shadow-surface)]"><p className="text-sm font-bold">Passengers</p><div className="mt-4 space-y-3">{savedPassengers.map((passenger) => <div key={passenger.id} className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-canvas"><UserRound size={18} /></span><div><p className="font-bold">{passenger.name}</p><p className="text-sm text-muted">{passenger.type} · saved profile</p></div><Check className="ml-auto text-clear" size={20} /></div>)}</div></div>
            <div className="rounded-2xl bg-surface p-5 shadow-[var(--shadow-surface)]"><p className="text-sm font-bold">Payment</p><div className="mt-4 flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-canvas"><LockKeyhole size={18} /></span><div><p className="font-bold">{payment.label} · ready</p><p className="text-sm text-muted">{payment.detail} · {walletLabel}</p></div><Check className="ml-auto text-clear" size={20} /></div></div>
          </div>
        </section>

        <aside className="h-fit rounded-2xl bg-surface p-6 shadow-[var(--shadow-surface)] lg:sticky lg:top-6">
          <p className="text-sm font-bold text-muted">Your journey</p>
          <div className="mt-4 rounded bg-board px-3 py-2 text-sm font-extrabold uppercase tracking-wide text-ink">{train.name} · {train.number}</div>
          <div className="mt-6 flex items-center gap-3"><div><p className="text-2xl font-extrabold">{stationCode(train, "from")}</p><p className="text-sm text-muted">{train.departure}</p></div><div className="h-px flex-1 bg-hairline" /><ArrowRight className="text-muted" size={18} /><div className="text-right"><p className="text-2xl font-extrabold">{stationCode(train, "to")}</p><p className="text-sm text-muted">{train.arrival}</p></div></div>
          <div className="mt-5 flex items-center justify-between border-t border-hairline pt-5 text-sm"><span className="text-muted">{dateLabel} · {active.label}</span><span className="font-extrabold tabular-nums">₹{active.fare.toLocaleString("en-IN")}</span></div>
          {session === "session-expired" && <div className="mt-5 rounded-xl bg-held/10 p-4 text-sm"><p className="font-bold text-held">Session expired</p><p className="mt-1 leading-6 text-muted">Your Ready Room is retained. Sign in once, then continue this exact booking.</p><button onClick={() => setManualSession("armed")} className="mt-3 min-h-11 rounded-xl bg-rail px-4 py-3 font-bold text-chrome">Re-login and continue</button></div>}
          {session === "refreshing" && <p className="mt-5 rounded-xl bg-caution/10 p-4 text-sm text-caution">Refreshing your session quietly. Your booking stays staged.</p>}
          <button disabled={!raceOpen || session === "session-expired" || forced === "empty"} onClick={fireBooking} className={`mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 py-3 font-bold transition active:translate-y-px disabled:cursor-not-allowed disabled:bg-disabled-ash ${raceOpen ? "bg-saffron text-chrome" : "bg-rail text-chrome"}`}>{raceOpen ? "Book now" : "Waiting for Tatkal"}<ArrowRight size={18} /></button>
          <div className="mt-4 flex items-center gap-2 text-xs text-muted"><ShieldCheck size={15} /> Your intent is saved on this device.</div>
        </aside>
      </div>
    </main>
  );
}

function describeReadyWindow(window: TatkalWindowResponse | null) {
  if (!window) return "Tatkal timing is loading";
  const opensAt = new Date(window.opensAt).toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  });
  return window.state === "open" ? "Tatkal is open now" : window.state === "closed" ? "Tatkal is closed" : `Opens ${opensAt} IST`;
}

function demoWallet() {
  return { userId: "demo-user", availablePaise: 300000, heldPaise: 0, currency: "INR" };
}

function deriveWindow(trainId: string, classCode: string, date: string, now: number): TatkalWindowResponse | null {
  if (!date) return null;
  const journeyDate = new Date(`${date}T00:00:00+05:30`);
  const opensAt = new Date(journeyDate);
  opensAt.setDate(opensAt.getDate() - 1);
  opensAt.setHours(10, 0, 0, 0);
  const closesAt = new Date(journeyDate);
  closesAt.setHours(23, 59, 59, 0);
  const state = now < opensAt.getTime() ? "upcoming" : now >= closesAt.getTime() ? "closed" : "open";
  return {
    trainId,
    classCode,
    date,
    bookingDate: opensAt.toISOString().slice(0, 10),
    opensAt: opensAt.getTime(),
    closesAt: closesAt.getTime(),
    state,
    source: "timetable-rule",
    rule: "Tatkal opens at 10:00 IST one calendar day before departure from the boarding origin.",
  };
}
