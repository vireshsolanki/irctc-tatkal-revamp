"use client";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, Clock3 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArmedChip, type ArmedChipState } from "@/components/ArmedChip";
import { BookingOutcome } from "@/components/BookingOutcome";
import { LoginMenu } from "@/components/LoginMenu";
import { PayStream, type PayStreamStage, type StageKey, type StageStatus } from "@/components/PayStream";
import { PlanHealth } from "@/components/PlanHealth";
import { Suggester } from "@/components/Suggester";
import { savedPassengers } from "@/fixtures/trains";
import { apiBase, armBooking, computeBeaconProof, fetchTatkalWindow, fetchTrainResults, findClass, findTrain, submitBooking, type BookingDemoOutcome, type BookingResult, type Passenger } from "@/lib/contract";
import { SEED_PLAN, findPlan, usePlansStore } from "@/lib/plans";
import { keyOf, rankAlternatives, type Suggestion } from "@/lib/rank";
import { useServerClock } from "@/lib/session";
import { useBookingStore } from "@/lib/store";
import { isTatkalDemo } from "@/lib/tatkal";
import { countdownClock, deriveWindow, formatClock, secondsUntil } from "@/lib/window";
type RaceState = "before" | "armed" | "payable" | "paying" | "confirmed" | "soldout" | "waitlisted" | "reverify" | "error";
const RACE_STATES: RaceState[] = ["before", "armed", "payable", "paying", "confirmed", "soldout", "waitlisted", "reverify", "error"];
const isRaceState = (v?: string): v is RaceState => Boolean(v) && (RACE_STATES as string[]).includes(v as string);
interface RaceScreenProps { planId: string; initialEpoch: number; frozenNow?: string; forcedState?: string; }
const STAGE_DEFS: { key: StageKey; label: string }[] = [{ key: "proof", label: "Proof of presence" }, { key: "wallet", label: "Wallet hold" }, { key: "berth", label: "Berth allocation" }, { key: "settlement", label: "Settlement" }, { key: "pnr", label: "PNR reveal" }];
const buildStages = (): PayStreamStage[] => STAGE_DEFS.map((d, i) => ({ ...d, status: (i === 0 ? "active" : "pending") as StageStatus }));
const advance = (prev: PayStreamStage[], key: StageKey, status: StageStatus = "active", detail?: string): PayStreamStage[] => prev.map((s) => (s.status === "active" && s.key !== key ? { ...s, status: "done" as const } : s.key === key ? { ...s, status, detail: detail ?? s.detail } : s));
const isReArm = (m: string) => /verified/i.test(m);
const isSoldOut = (m: string) => /taken at confirm time|sold out|availability changed|seats.*gone/i.test(m);
const isNoFunds = (m: string) => /wallet|railwaycoin|balance|insufficient/i.test(m);
function DigitRoll({ text, reduced }: { text: string; reduced: boolean | null }) {
  return <div className="mt-4 flex justify-center text-6xl font-extrabold tabular-nums tracking-tight sm:text-7xl">{text.split("").map((char, index) => (
    <span key={index} className="relative inline-block overflow-hidden text-center" style={{ width: char === ":" ? "0.55ch" : "1ch" }}>
      <AnimatePresence mode="popLayout" initial={false}><motion.span key={`${index}-${char}`} initial={reduced ? false : { y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduced ? { opacity: 0 } : { y: -24, opacity: 0 }} transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 100, damping: 20 }} className="block">{char}</motion.span></AnimatePresence>
    </span>
  ))}</div>;
}
export function RaceScreen({ planId, initialEpoch, frozenNow, forcedState }: RaceScreenProps) {
  const router = useRouter(); const searchParams = useSearchParams(); const demoMode = !apiBase || isTatkalDemo(searchParams); const epoch = useServerClock(initialEpoch, frozenNow); const reduced = useReducedMotion();
  const { plans, updatePlan, markBooked } = usePlansStore(); const plan = findPlan(plans, planId) ?? SEED_PLAN; const { armCredentials, setArmCredentials, setBooking } = useBookingStore();
  const trainsQuery = useQuery({ queryKey: ["trains"], queryFn: () => fetchTrainResults() }); const trains = trainsQuery.data?.trains ?? []; const train = findTrain(trains, plan.trainId); const active = train ? findClass(train, plan.classCode) : undefined; const journeyDate = plan.date;
  const windowQuery = useQuery({ queryKey: ["tatkal-window", train?.id, active?.code, journeyDate], queryFn: () => fetchTatkalWindow(train!.id, active!.code, journeyDate), enabled: Boolean(apiBase && train && active && journeyDate && !frozenNow), retry: false });
  // The E2E/demo harness freezes `now` via the URL, but `/api/window` always
  // resolves against the backend's live clock. Prefer the local derivation
  // whenever time is frozen so the UI state matches the presented timestamp.
  const resolvedWindow = frozenNow
    ? deriveWindow(train?.id ?? "", active?.code ?? "", journeyDate, epoch)
    : (windowQuery.data ?? deriveWindow(train?.id ?? "", active?.code ?? "", journeyDate, epoch));
  const raceEpoch = resolvedWindow?.opensAt ?? epoch; const seconds = secondsUntil(raceEpoch, epoch);
  const windowOpen = demoMode || resolvedWindow?.state === "open" || seconds === 0; const derived: RaceState = windowOpen ? "payable" : seconds > 0 && seconds <= 120 ? "armed" : "before"; const forced = isRaceState(forcedState) ? forcedState : undefined;
  const [phase, setPhase] = useState<RaceState | null>(null);
  const [stages, setStages] = useState<PayStreamStage[]>(() => (forced === "paying" ? advance(advance(buildStages(), "wallet", "done"), "berth") : buildStages()));
  const [entitlement, setEntitlement] = useState<number | null>(null); const [queuePosition, setQueuePosition] = useState<number | undefined>(undefined); const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(forced === "error" ? "The payment handoff did not finish." : forced === "soldout" ? "Seats for this train were taken at confirm time." : null);
  const [result, setResult] = useState<BookingResult | null>(null);
  const timersRef = useRef<number[]>([]); useEffect(() => () => { timersRef.current.forEach((id) => window.clearTimeout(id)); }, []);
  const state: RaceState = phase ?? forced ?? derived;
  const passengers: Passenger[] = plan.passengerIds.map((id) => savedPassengers.find((p) => p.id === id)).filter((p): p is Passenger => Boolean(p));
  const activePassengers = passengers.length ? passengers : savedPassengers; const fareTotal = (active?.fare ?? plan.farePerPassenger) * activePassengers.length; const showPayable = state === "payable" || state === "reverify";
  const suggestions: Suggestion[] = state === "soldout" ? rankAlternatives({ trains, originTrainId: plan.trainId, originClassCode: plan.classCode, originDate: plan.date, passengerCount: activePassengers.length }) : [];
  const demoArm = demoMode && state !== "before";
  const chipEntitlement = entitlement ?? (demoArm ? 4 : undefined);
  const chipExpiresAt = armCredentials?.expiresAt ?? (demoArm ? raceEpoch + 28 * 60_000 : undefined);
  const chipState: ArmedChipState = state === "reverify" ? "reverifying" : state === "before" ? "unarmed" : armCredentials && armCredentials.expiresAt <= epoch ? "expired" : entitlement !== null || armCredentials || demoArm ? "armed" : "unarmed";
  const heldLine = state === "error" && stages.some((s) => s.key === "wallet" && s.status === "failed") ? `₹${fareTotal.toLocaleString("en-IN")} held — releases automatically` : null;
  useEffect(() => {
    if (!apiBase || !train || !active || !journeyDate) return;
    if (state !== "armed" && state !== "payable") return;
    if (armCredentials && armCredentials.expiresAt > Date.now()) return;
    armBooking({ trainId: train.id, classCode: active.code, date: journeyDate }).then((res) => { setArmCredentials({ token: res.token, beacon: res.beacon, expiresAt: res.expiresAt }); setEntitlement(res.entitlement); setQueuePosition(res.queuePosition); }).catch(() => {});
  }, [train, active, journeyDate, state, armCredentials, setArmCredentials]);
  function clearTimers() { timersRef.current.forEach((id) => window.clearTimeout(id)); timersRef.current = []; }
  function wait(ms: number) { return new Promise<void>((resolve) => { timersRef.current.push(window.setTimeout(resolve, ms)); }); }
  function dwell() {
    const order: StageKey[] = ["berth", "settlement"]; let i = 0;
    const step = () => { setStages((prev) => advance(prev, order[i])); i += 1; if (i < order.length) timersRef.current.push(window.setTimeout(step, reduced ? 0 : 350)); };
    timersRef.current.push(window.setTimeout(step, reduced ? 0 : 350));
  }
  async function cascade(pnr: string) {
    for (const key of ["berth", "settlement", "pnr"] as StageKey[]) {
      setStages((prev) => advance(prev, key)); await wait(reduced ? 0 : 140);
      setStages((prev) => prev.map((s) => (s.key === key ? { ...s, status: "done" as const, detail: key === "pnr" ? pnr : s.detail } : s)));
    }
  }
  async function forceArm(trainId: string, classCode: string, date: string) {
    const armed = await armBooking({ trainId, classCode, date });
    setArmCredentials({ token: armed.token, beacon: armed.beacon, expiresAt: armed.expiresAt }); setEntitlement(armed.entitlement); setQueuePosition(armed.queuePosition); return { token: armed.token, beacon: armed.beacon };
  }
  async function ensureArmed(trainId: string, classCode: string, date: string) {
    if (!apiBase) return undefined;
    if (armCredentials && armCredentials.expiresAt > Date.now()) return { token: armCredentials.token, beacon: armCredentials.beacon };
    return forceArm(trainId, classCode, date);
  }
  async function attempt(trainId: string, classCode: string, date: string, autoWaitlist: boolean, fare: number, demoState: BookingDemoOutcome | undefined, credentials?: { token: string; beacon: string }) {
    const idempotencyKey = crypto.randomUUID();
    const proof = apiBase && credentials ? await computeBeaconProof(credentials.beacon, credentials.token, idempotencyKey) : undefined;
    setStages((prev) => advance(prev, "wallet")); dwell();
    return submitBooking({ trainId, classCode, date, passengers: activePassengers, paymentMethodId: plan.paymentMethodId, farePerPassenger: fare, token: credentials?.token, proof, idempotencyKey, autoWaitlist, demoState: !apiBase ? demoState : undefined });
  }
  async function runBooking(trainId: string, classCode: string, date: string, autoWaitlist: boolean, fare: number, demoState?: BookingDemoOutcome) {
    setPhase("paying"); setErrorMessage(null); setStages(buildStages()); clearTimers();
    try {
      const credentials = await ensureArmed(trainId, classCode, date);
      let booking: BookingResult;
      try { booking = await attempt(trainId, classCode, date, autoWaitlist, fare, demoState, credentials); }
      catch (err) {
        const message = err instanceof Error ? err.message : "The payment handoff did not finish.";
        if (!isReArm(message)) throw err;
        clearTimers(); setPhase("reverify");
        const retried = await forceArm(trainId, classCode, date);
        setPhase("paying"); setStages(buildStages());
        booking = await attempt(trainId, classCode, date, autoWaitlist, fare, demoState, retried);
      }
      clearTimers(); await cascade(booking.pnr);
      setResult(booking); setBooking(booking); markBooked(plan.id, booking.pnr);
      setPhase(booking.status === "waitlisted" ? "waitlisted" : "confirmed");
    } catch (err) {
      clearTimers();
      const message = err instanceof Error ? err.message : "The payment handoff did not finish.";
      setErrorMessage(message);
      if (isSoldOut(message)) { setStages((prev) => advance(prev, "berth", "failed", message)); setPhase("soldout"); }
      else if (isNoFunds(message)) { setStages((prev) => advance(prev, "wallet", "failed", message)); setPhase("error"); }
      else setPhase("error");
    }
  }
  function confirm() {
    if (!train || !active || phase === "paying" || phase === "reverify") return;
    let demo: BookingDemoOutcome | undefined = forced === "soldout" ? "soldout" : forced === "waitlisted" ? "waitlisted" : undefined;
    // Mock demo: a waitlisted class fails into the suggester; an available one confirms into a PNR.
    if (!demo && !apiBase) {
      const availDay = active.availability.find((d) => d.date === journeyDate);
      if (availDay?.state === "WL") demo = "soldout";
    }
    void runBooking(train.id, active.code, journeyDate, false, active.fare, demo);
  }
  async function rebook(choice: Suggestion) {
    if (choice.isWaitlist) { void runBooking(plan.trainId, plan.classCode, plan.date, true, active?.fare ?? plan.farePerPassenger, !apiBase ? "waitlisted" : undefined); return; }
    const classChanged = choice.classCode !== active?.code;
    if (classChanged) {
      setBusyKey(keyOf(choice.trainId, choice.classCode, choice.date));
      try { await forceArm(choice.trainId, choice.classCode, choice.date); } catch (err) { setBusyKey(null); setErrorMessage(err instanceof Error ? err.message : "This booking could not be armed."); setPhase("error"); return; }
      setBusyKey(null);
    }
    updatePlan(plan.id, { trainId: choice.trainId, classCode: choice.classCode, date: choice.date, switchedFrom: classChanged ? active?.code : plan.switchedFrom });
    void runBooking(choice.trainId, choice.classCode, choice.date, false, choice.farePerPassenger);
  }
  if (!train || !active) return <main data-ready="true" className="min-h-[100dvh] bg-canvas" />;
  const dateLabel = journeyDate ? new Date(`${journeyDate}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "";
  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas text-ink">
      <header className="bg-rail text-chrome"><div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <div className="flex items-center gap-3"><button aria-label="Back to plans" onClick={() => router.push("/plans")} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-chrome-muted transition hover:bg-chrome/10"><ChevronLeft size={22} /></button><div><p className="text-sm font-bold tracking-wide">Platform <span className="text-board">10</span></p><p className="text-xs text-chrome-muted">Your plan</p></div></div>
        <div className="flex items-center gap-2"><time dateTime={new Date(epoch).toISOString()} className="flex min-h-11 items-center gap-2 rounded-xl border border-chrome/40 px-3 font-mono text-sm tabular-nums text-chrome"><Clock3 size={16} />{formatClock(epoch)}</time><LoginMenu /></div>
      </div></header>
      <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
        <div className="rounded-2xl bg-surface p-5 shadow-[var(--shadow-surface)]">
          <div className="rounded bg-board px-3 py-2 text-sm font-extrabold uppercase tracking-wide text-ink">{train.name} · {train.number}</div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"><span className="text-muted">{dateLabel} · {active.label} · {activePassengers.length} passenger{activePassengers.length === 1 ? "" : "s"}</span><span className="text-lg font-extrabold tabular-nums">₹{fareTotal.toLocaleString("en-IN")}</span></div>
        </div>
        {state !== "confirmed" && state !== "waitlisted" && state !== "error" && <div className="mt-4 flex justify-center"><ArmedChip state={chipState} attemptsRemaining={chipEntitlement} expiresAt={chipExpiresAt} nowEpoch={epoch} queuePosition={queuePosition} onReArm={() => void forceArm(train.id, active.code, journeyDate)} /></div>}
        {(state === "before" || state === "armed") && <section className="mt-6 rounded-2xl bg-surface p-6 text-center shadow-[var(--shadow-surface)] sm:p-10"><p className="text-sm font-medium text-muted">Countdown to Tatkal</p><DigitRoll text={countdownClock(seconds)} reduced={reduced} />{state === "before" && <div className="mt-6"><PlanHealth train={train} classCode={active.code} date={journeyDate} variant="strip" /></div>}</section>}
        {showPayable && <section className="mt-6 rounded-2xl bg-surface p-6 text-center shadow-[var(--shadow-surface)] sm:p-10"><p className="text-sm font-medium text-muted">Tatkal is open</p><motion.button type="button" onClick={confirm} initial={reduced ? false : { opacity: 0, y: 20, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 100, damping: 20 }} className="mt-6 flex min-h-16 w-full items-center justify-center rounded-2xl bg-saffron px-6 py-5 text-lg font-extrabold text-chrome shadow-[var(--shadow-surface)] transition active:translate-y-px">Pay ₹{fareTotal.toLocaleString("en-IN")} now</motion.button></section>}
        {state === "paying" && <div className="mt-6"><PayStream stages={stages} amount={fareTotal} beacon={armCredentials?.beacon} /></div>}
        {state === "soldout" && <div className="mt-6 space-y-6"><PayStream stages={stages} amount={fareTotal} beacon={armCredentials?.beacon} /><Suggester suggestions={suggestions} passengerCount={activePassengers.length} onPick={rebook} busyKey={busyKey} /></div>}
        {state === "confirmed" && <><motion.div initial={reduced ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 100, damping: 20 }} className="mt-6 rounded-2xl bg-rail p-6 text-center text-chrome shadow-[var(--shadow-surface)]"><p className="text-xs font-bold uppercase tracking-wide text-chrome-muted">Your PNR</p><p className="mt-2 font-mono text-3xl tabular-nums text-board">{result?.pnr ?? "demo"}</p><p className="mt-2 text-sm text-chrome-muted">{train.name} · {active.label} · Coach {result?.coach || "B2"} Berth {result?.berth || 42}</p></motion.div><BookingOutcome kind="success" onAction={() => router.push(`/pnr/${result?.pnr ?? "demo"}`)} /></>}
        {state === "waitlisted" && <div className="mt-6"><BookingOutcome kind="waitlisted" position={result?.waitlistPosition ?? 3} onAction={() => router.push(`/waitlist?train=${plan.trainId}&class=${plan.classCode}&date=${plan.date}`)} onSecondary={() => router.push(`/pnr/${result?.pnr ?? "WL0000000003"}`)} /></div>}
        {state === "error" && <div className="mt-6"><BookingOutcome kind="error" message={errorMessage ?? undefined} onAction={() => { setPhase(null); setErrorMessage(null); }} />{heldLine && <p className="mt-3 text-center text-sm text-held">{heldLine}</p>}</div>}
      </div>
    </main>
  );
}
