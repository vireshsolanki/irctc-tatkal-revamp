"use client";

import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArmedChip, type ArmedChipState } from "@/components/ArmedChip";
import { BoardHeader } from "@/components/BoardHeader";
import { BookingOutcome } from "@/components/BookingOutcome";
import { GroupOutcome } from "@/components/GroupOutcome";
import { AppHeader } from "@/components/brand/AppHeader";
import { Button } from "@/components/Button";
import { SectionHeader } from "@/components/landing/SectionHeader";
import { PayStream, type PayStreamStage, type StageKey, type StageStatus } from "@/components/PayStream";
import { PlanHealth } from "@/components/PlanHealth";
import { RaceTelemetry, type RaceTelemetryData } from "@/components/RaceTelemetry";
import { Suggester } from "@/components/Suggester";
import { savedPassengers, trains as fixtureTrains } from "@/fixtures/trains";

import { authenticatedFetch } from "@/lib/auth";
import {
  apiBase,
  armBooking,
  computeBeaconProof,
  fetchTatkalWindow,
  fetchTrainResults,
  findClass,
  findTrain,
  submitBooking,
  type BookingDemoOutcome,
  type BookingResult,
  type Passenger,
} from "@/lib/contract";
import { DRILL_SHARD, drillDate, drillFare, drillLabel } from "@/lib/drill";
import { deriveGroupState, fixtureGroup, type GroupBooking, type GroupMember } from "@/lib/group";
import { HOUSE_SPRING, fadeSlideX } from "@/lib/motion";
import { SEED_PLAN, findPlan, usePlansStore } from "@/lib/plans";
import { keyOf, rankAlternatives, type Suggestion } from "@/lib/rank";
import { useRehearsalClock, useServerClock } from "@/lib/session";
import { useBookingStore } from "@/lib/store";
import { isHackathonMode, isTatkalDemo, raceHref } from "@/lib/tatkal";
import { countdownClock, deriveWindow, formatClockMs, formatStampIST, raceEpochOf, secondsUntil } from "@/lib/window";

type RaceState = "before" | "armed" | "payable" | "paying" | "confirmed" | "partial" | "soldout" | "waitlisted" | "reverify" | "error";
const RACE_STATES: RaceState[] = ["before", "armed", "payable", "paying", "confirmed", "partial", "soldout", "waitlisted", "reverify", "error"];
const isRaceState = (v?: string): v is RaceState => Boolean(v) && (RACE_STATES as string[]).includes(v as string);

interface RaceScreenProps {
  planId: string;
  initialEpoch: number;
  frozenNow?: string;
  forcedState?: string;
  rehearsal?: { leadSeconds: number };
}

const STAGE_DEFS: { key: StageKey; label: string }[] = [
  { key: "proof", label: "Proof of presence" },
  { key: "wallet", label: "Wallet hold" },
  { key: "berth", label: "Berth allocation" },
  { key: "settlement", label: "Settlement" },
  { key: "pnr", label: "PNR reveal" },
];

const buildStages = (): PayStreamStage[] =>
  STAGE_DEFS.map((d, i) => ({ ...d, status: (i === 0 ? "active" : "pending") as StageStatus }));

const advance = (
  prev: PayStreamStage[],
  key: StageKey,
  status: StageStatus = "active",
  detail?: string
): PayStreamStage[] =>
  prev.map((s) =>
    s.status === "active" && s.key !== key
      ? { ...s, status: "done" as const }
      : s.key === key
        ? { ...s, status, detail: detail ?? s.detail }
        : s
  );

const isReArm = (m: string) => /verified/i.test(m);
const isSoldOut = (m: string) => /taken at confirm time|sold out|availability changed|seats.*gone/i.test(m);
const isNoFunds = (m: string) => /wallet|railwaycoin|balance|insufficient/i.test(m);

const REDUCED_TRANSITION = { duration: 0 };
const DIGIT_INITIAL = { y: 24, opacity: 0 };
const DIGIT_ANIMATE = { y: 0, opacity: 1 };
const DIGIT_EXIT = { y: -24, opacity: 0 };
const DIGIT_REDUCED_EXIT = { opacity: 0 };

function DigitRoll({ text, reduced }: { text: string; reduced: boolean | null }) {
  return (
    <div className="mt-4 flex justify-center text-6xl font-extrabold tabular-nums tracking-tight sm:text-7xl">
      {text.split("").map((char, index) => (
        <span
          key={index}
          className="relative inline-block overflow-hidden text-center"
          style={{ width: char === ":" ? "0.55ch" : "1ch" }}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={`${index}-${char}`}
              initial={reduced ? false : DIGIT_INITIAL}
              animate={DIGIT_ANIMATE}
              exit={reduced ? DIGIT_REDUCED_EXIT : DIGIT_EXIT}
              transition={reduced ? REDUCED_TRANSITION : HOUSE_SPRING}
              className="block"
            >
              {char}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </div>
  );
}

export function RaceScreen({ planId, initialEpoch, frozenNow, forcedState, rehearsal }: RaceScreenProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const demoMode = !apiBase || isTatkalDemo(searchParams);
  const rehearsing = Boolean(rehearsal);
  const reduced = useReducedMotion();
  const { plans, updatePlan, markBooked } = usePlansStore();
  const storedPlan = findPlan(plans, planId);
  const plan = storedPlan ?? SEED_PLAN;
  const planHydrated = Boolean(storedPlan) || planId === SEED_PLAN.id;
  const { armCredentials, setArmCredentials, setBooking, setGroup } = useBookingStore();
  const trainsQuery = useQuery({
    queryKey: ["trains", plan.trainId, plan.classCode, plan.date],
    queryFn: () => fetchTrainResults(new URLSearchParams({ date: plan.date, days: "1", limit: "50", classCode: plan.classCode })),
  });
  const trains = trainsQuery.data?.trains ?? [];
  const train = findTrain(trains, plan.trainId) ?? findTrain(fixtureTrains, plan.trainId);
  const active = train ? findClass(train, plan.classCode) : undefined;
  const journeyDate = plan.date;
  const rehearsalOpensAt = deriveWindow(train?.id ?? "", active?.code ?? "", journeyDate, initialEpoch)?.opensAt ?? raceEpochOf(initialEpoch);
  const serverEpoch = useServerClock(initialEpoch, rehearsing ? undefined : frozenNow);
  const rehearsalClock = useRehearsalClock(rehearsalOpensAt, (rehearsal?.leadSeconds ?? 5) * 1000, rehearsing);
  const epoch = rehearsing ? rehearsalClock.epoch : serverEpoch;
  const offsetMs = rehearsing ? rehearsalClock.offsetMs : 0;


  const windowQuery = useQuery({
    queryKey: ["tatkal-window", train?.id, active?.code, journeyDate],
    queryFn: () => fetchTatkalWindow(train!.id, active!.code, journeyDate),
    enabled: Boolean(apiBase && train && active && journeyDate && !frozenNow),
    retry: false,
  });

  const resolvedWindow = rehearsing
    ? deriveWindow(train?.id ?? "", active?.code ?? "", journeyDate, epoch)
    : frozenNow
      ? deriveWindow(train?.id ?? "", active?.code ?? "", journeyDate, epoch)
      : (windowQuery.data ?? deriveWindow(train?.id ?? "", active?.code ?? "", journeyDate, epoch));

  const raceEpoch = resolvedWindow?.opensAt ?? epoch;
  const seconds = secondsUntil(raceEpoch, epoch);
  const windowOpen = rehearsing ? seconds === 0 : (demoMode || resolvedWindow?.state === "open" || seconds === 0);
  const derived: RaceState = windowOpen ? "payable" : seconds > 0 && seconds <= 120 ? "armed" : "before";
  const forced = isRaceState(forcedState) ? forcedState : undefined;

  const [phase, setPhase] = useState<RaceState | null>(null);
  const [stages, setStages] = useState<PayStreamStage[]>(() =>
    forced === "paying" ? advance(advance(buildStages(), "wallet", "done"), "berth") : buildStages()
  );
  const [entitlement, setEntitlement] = useState<number | null>(null);
  const [queuePosition, setQueuePosition] = useState<number | undefined>(undefined);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    forced === "error"
      ? "The payment handoff did not finish."
      : forced === "soldout"
        ? "Seats for this train were taken at confirm time."
        : null
  );
  const [result, setResult] = useState<BookingResult | null>(null);
  const [group, setGroupState] = useState<GroupBooking | null>(null);
  const [telemetry, setTelemetry] = useState<RaceTelemetryData>({});
  const [drillBusy, setDrillBusy] = useState(false);
  const bookingMeasurementRef = useRef<{ respondedAt: number; bookMs: number } | null>(null);
  const armedForRef = useRef<{ trainId: string; classCode: string; date: string } | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const passengers: Passenger[] = plan.passengerIds
    .map((id) => savedPassengers.find((p) => p.id === id))
    .filter((p): p is Passenger => Boolean(p));
  const activePassengers = passengers.length ? passengers : savedPassengers;
  const effectiveForced = forced === "partial" && activePassengers.length === 1 ? "confirmed" : forced;
  const state: RaceState = phase ?? effectiveForced ?? derived;
  const forcedGroup = (effectiveForced === "confirmed" || effectiveForced === "partial" || effectiveForced === "waitlisted")
    && activePassengers.length > 1
    ? fixtureGroup(activePassengers, effectiveForced === "partial" ? "partial" : effectiveForced, {
        trainId: plan.trainId,
        classCode: plan.classCode,
        date: plan.date,
        quota: "Tatkal",
        fare: active?.fare ?? plan.farePerPassenger,
      })
    : null;
  const visibleGroup = forcedGroup ?? group;
  const fareTotal = (active?.fare ?? plan.farePerPassenger) * activePassengers.length;
  const showPayable = state === "payable" || state === "reverify";
  const suggestions: Suggestion[] =
    state === "soldout"
      ? rankAlternatives({
          trains,
          originTrainId: plan.trainId,
          originClassCode: plan.classCode,
          originDate: plan.date,
          passengerCount: activePassengers.length,
        })
      : [];
  const demoArm = demoMode && state !== "before";
  const chipEntitlement = entitlement ?? (demoArm ? 4 : undefined);
  const chipExpiresAt = armCredentials?.expiresAt ?? (demoArm ? raceEpoch + 28 * 60_000 : undefined);
  const chipState: ArmedChipState =
    state === "reverify"
      ? "reverifying"
      : state === "before"
        ? "unarmed"
        : armCredentials && armCredentials.expiresAt <= epoch
          ? "expired"
          : entitlement !== null || armCredentials || demoArm
            ? "armed"
            : "unarmed";
  const heldLine =
    state === "error" && stages.some((s) => s.key === "wallet" && s.status === "failed")
      ? `₹${fareTotal.toLocaleString("en-IN")} held — releases automatically`
      : null;

  useEffect(() => {
    if (!planHydrated) return;
    if (!apiBase || !train || !active || !journeyDate) return;
    if (state !== "armed" && state !== "payable") return;
    if (armCredentials && armCredentials.expiresAt > Date.now()) return;
    const armStartedAt = performance.now();
    armBooking({ trainId: train.id, classCode: active.code, date: journeyDate })
      .then((res) => {
        const armMs = Math.round(performance.now() - armStartedAt);
        setArmCredentials({ token: res.token, beacon: res.beacon, expiresAt: res.expiresAt });
        setEntitlement(res.entitlement);
        setQueuePosition(res.queuePosition);
        armedForRef.current = { trainId: train.id, classCode: active.code, date: journeyDate };
        setTelemetry((current) => ({
          ...current,
          armedAt: Date.now() + offsetMs,
          armMs,
          entitlement: res.entitlement,
          queuePosition: res.queuePosition,
        }));
      })
      .catch(() => {});
  }, [planHydrated, train, active, journeyDate, state, armCredentials, offsetMs, setArmCredentials]);

  function clearTimers() {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }

  function wait(ms: number) {
    return new Promise<void>((resolve) => {
      timersRef.current.push(window.setTimeout(resolve, ms));
    });
  }

  function dwell() {
    const order: StageKey[] = ["berth", "settlement"];
    let i = 0;
    const step = () => {
      setStages((prev) => advance(prev, order[i]));
      i += 1;
      if (i < order.length) timersRef.current.push(window.setTimeout(step, reduced ? 0 : 350));
    };
    timersRef.current.push(window.setTimeout(step, reduced ? 0 : 350));
  }

  async function cascade(pnr: string) {
    for (const key of ["berth", "settlement", "pnr"] as StageKey[]) {
      setStages((prev) => advance(prev, key));
      await wait(reduced ? 0 : 140);
      setStages((prev) =>
        prev.map((s) => (s.key === key ? { ...s, status: "done" as const, detail: key === "pnr" ? pnr : s.detail } : s))
      );
    }
  }

  async function forceArm(trainId: string, classCode: string, date: string) {
    const armStartedAt = performance.now();
    const armed = await armBooking({ trainId, classCode, date });
    const armMs = Math.round(performance.now() - armStartedAt);
    setArmCredentials({ token: armed.token, beacon: armed.beacon, expiresAt: armed.expiresAt });
    setEntitlement(armed.entitlement);
    setQueuePosition(armed.queuePosition);
    armedForRef.current = { trainId, classCode, date };
    setTelemetry((current) => ({
      ...current,
      armedAt: Date.now() + offsetMs,
      armMs,
      entitlement: armed.entitlement,
      queuePosition: armed.queuePosition,
    }));
    return { token: armed.token, beacon: armed.beacon };
  }

  async function ensureArmed(trainId: string, classCode: string, date: string) {
    if (!apiBase) return undefined;
    const matchesRequest = armedForRef.current?.trainId === trainId
      && armedForRef.current.classCode === classCode
      && armedForRef.current.date === date;
    if (matchesRequest && armCredentials && armCredentials.expiresAt > Date.now()) {
      return { token: armCredentials.token, beacon: armCredentials.beacon };
    }
    return forceArm(trainId, classCode, date);
  }

  async function attempt(
    trainId: string,
    classCode: string,
    date: string,
    autoWaitlist: boolean,
    fare: number,
    demoState: BookingDemoOutcome | undefined,
    credentials?: { token: string; beacon: string }
  ) {
    const idempotencyKey = crypto.randomUUID();
    const proof =
      apiBase && credentials
        ? await computeBeaconProof(credentials.beacon, credentials.token, idempotencyKey)
        : undefined;
    setStages((prev) => advance(prev, "wallet"));
    dwell();
    const requestAt = Date.now() + offsetMs;
    const bookStartedAt = performance.now();
    setTelemetry((current) => ({ ...current, requestAt }));
    try {
      const booking = await submitBooking({
        trainId,
        classCode,
        date,
        passengers: activePassengers,
        paymentMethodId: plan.paymentMethodId,
        farePerPassenger: fare,
        token: credentials?.token,
        proof,
        idempotencyKey,
        autoWaitlist,
        demoState: !apiBase ? demoState : undefined,
      });
      const respondedAt = Date.now() + offsetMs;
      const bookMs = Math.round(performance.now() - bookStartedAt);
      bookingMeasurementRef.current = { respondedAt, bookMs };
      setTelemetry((current) => ({ ...current, respondedAt, bookMs }));
      return booking;
    } catch (error) {
      const respondedAt = Date.now() + offsetMs;
      const bookMs = Math.round(performance.now() - bookStartedAt);
      bookingMeasurementRef.current = { respondedAt, bookMs };
      setTelemetry((current) => ({ ...current, respondedAt, bookMs }));
      throw error;
    }
  }

  async function attemptGroup(
    trainId: string,
    classCode: string,
    date: string,
    fare: number,
    demoState: BookingDemoOutcome | undefined,
    initialCredentials?: { token: string; beacon: string }
  ) {
    let credentials = initialCredentials;
    let rearmed = false;
    const members: GroupMember[] = [];

    for (let index = 0; index < activePassengers.length; index += 1) {
      const passenger = activePassengers[index];
      const startedAt = performance.now();
      const respondedAt = () => Date.now() + offsetMs;
      const idempotencyKey = crypto.randomUUID();
      const proof = apiBase && credentials
        ? await computeBeaconProof(credentials.beacon, credentials.token, idempotencyKey)
        : undefined;
      if (index === 0) {
        setStages((prev) => advance(prev, "wallet"));
        dwell();
        setTelemetry((current) => ({ ...current, requestAt: Date.now() + offsetMs }));
      }

      try {
        const booking = await submitBooking({
          trainId,
          classCode,
          date,
          passengers: [passenger],
          paymentMethodId: plan.paymentMethodId,
          farePerPassenger: fare,
          token: credentials?.token,
          proof,
          idempotencyKey,
          autoWaitlist: index > 0,
          demoState: !apiBase ? demoState : undefined,
        });
        const member: GroupMember = {
          passenger,
          status: booking.status === "waitlisted" ? "waitlisted" : "confirmed",
          result: booking,
          waitlistPosition: booking.waitlistPosition,
          ms: Math.round(performance.now() - startedAt),
          respondedAt: respondedAt(),
        };
        members.push(member);
      } catch (error) {
        const message = error instanceof Error ? error.message : "The payment handoff did not finish.";
        if (isReArm(message) && !rearmed) {
          rearmed = true;
          clearTimers();
          setPhase("reverify");
          credentials = await forceArm(trainId, classCode, date);
          setPhase("paying");
          setStages(buildStages());
          index -= 1;
          continue;
        }

        const member: GroupMember = {
          passenger,
          status: isSoldOut(message) ? "soldout" : "error",
          ms: Math.round(performance.now() - startedAt),
          respondedAt: respondedAt(),
          error: message,
        };
        members.push(member);
        if (index === 0 && member.status === "soldout") throw error;
      }
    }

    return {
      members,
      group: {
        members,
        primaryPnr: members.find((member) => member.status === "confirmed")?.result?.pnr ?? members.find((member) => member.result?.pnr)?.result?.pnr,
        state: deriveGroupState(members),
      } satisfies GroupBooking,
    };
  }

  async function runBooking(
    trainId: string,
    classCode: string,
    date: string,
    autoWaitlist: boolean,
    fare: number,
    demoState?: BookingDemoOutcome
  ) {
    setPhase("paying");
    setErrorMessage(null);
    setGroupState(null);
    setStages(buildStages());
    clearTimers();
    try {
      const credentials = await ensureArmed(trainId, classCode, date);
      if (activePassengers.length > 1) {
        const { group: bookedGroup } = await attemptGroup(trainId, classCode, date, fare, demoState, credentials);
        clearTimers();
        const primaryPnr = bookedGroup.primaryPnr;
        const confirmedMembers = bookedGroup.members.filter((member) => member.status === "confirmed");
        const results = bookedGroup.members.map((member) => member.result).filter((booking): booking is BookingResult => Boolean(booking));
        const firstResult = results[0];
        const groupMeasurements = bookedGroup.members.map((member) => ({
          name: member.passenger.name,
          status: member.status,
          label: member.status === "confirmed"
            ? `Berth allocated Â· ${member.passenger.name} Â· ${member.result?.coach ?? "—"}/${member.result?.berth ?? "—"} Â· ${member.ms ?? "—"} ms`
            : member.status === "waitlisted"
              ? `Waitlisted Â· ${member.passenger.name} Â· WL ${member.waitlistPosition ?? member.result?.waitlistPosition ?? "—"} Â· ${member.ms ?? "—"} ms`
              : member.status === "soldout"
                ? `Fast-rejected Â· ${member.passenger.name} Â· ${member.ms ?? "—"} ms`
                : `Failed Â· ${member.passenger.name} Â· ${member.ms ?? "—"} ms`,
          ms: member.ms,
          respondedAt: member.respondedAt,
        }));
        const waitlistedCount = bookedGroup.members.filter((member) => member.status === "waitlisted").length;
        const totalMs = bookedGroup.members.reduce((sum, member) => sum + (member.ms ?? 0), 0);
        setStages((prev) => prev.map((stage) => stage.key === "berth"
          ? { ...stage, detail: `${confirmedMembers.length} of ${bookedGroup.members.length} berths${waitlistedCount ? ` Â· ${waitlistedCount} waitlisted` : ` Â· ${totalMs} ms`}` }
          : stage));
        if (primaryPnr) await cascade(primaryPnr);
        const pnrs = results.map((booking) => booking.pnr);
        setStages((prev) => prev.map((stage) => stage.key === "pnr"
          ? { ...stage, detail: pnrs.join(" Â· ") }
          : stage));
        setGroupState(bookedGroup);
        setGroup(bookedGroup);
        if (firstResult) setResult(firstResult);
        if (firstResult) setBooking(confirmedMembers[0]?.result ?? firstResult);
        if (primaryPnr) markBooked(plan.id, primaryPnr);
        setTelemetry((current) => ({
          ...current,
          outcome: bookedGroup.state === "waitlisted" ? "waitlisted" : bookedGroup.state === "soldout" ? "soldout" : bookedGroup.state === "error" ? "error" : "confirmed",
          coach: confirmedMembers[0]?.result?.coach,
          berth: confirmedMembers[0]?.result?.berth,
          pnr: primaryPnr,
          serverBookedAt: confirmedMembers[0]?.result?.bookedAt ?? firstResult?.bookedAt,
          members: groupMeasurements,
        }));
        setPhase(bookedGroup.state === "error" ? "error" : bookedGroup.state);
        return;
      }
      setGroup(null);
      let booking: BookingResult;
      try {
        booking = await attempt(trainId, classCode, date, autoWaitlist, fare, demoState, credentials);
      } catch (err) {
        const message = err instanceof Error ? err.message : "The payment handoff did not finish.";
        if (!isReArm(message)) throw err;
        clearTimers();
        setPhase("reverify");
        const retried = await forceArm(trainId, classCode, date);
        setPhase("paying");
        setStages(buildStages());
        booking = await attempt(trainId, classCode, date, autoWaitlist, fare, demoState, retried);
      }
      clearTimers();
      const measurement = bookingMeasurementRef.current;
      if (measurement) {
        setStages((prev) => prev.map((stage) => stage.key === "berth"
          ? { ...stage, detail: `allocated in ${measurement.bookMs} ms` }
          : stage));
      }
      await cascade(booking.pnr);
      if (measurement) {
        setStages((prev) => prev.map((stage) => stage.key === "pnr"
          ? { ...stage, detail: `${booking.pnr} · ${formatClockMs(measurement.respondedAt)} IST` }
          : stage));
      }
      setResult(booking);
      setBooking(booking);
      markBooked(plan.id, booking.pnr);
      setTelemetry((current) => ({
        ...current,
        outcome: booking.status === "waitlisted" ? "waitlisted" : "confirmed",
        coach: booking.coach,
        berth: booking.berth,
        pnr: booking.pnr,
        serverBookedAt: booking.bookedAt,
      }));
      setPhase(booking.status === "waitlisted" ? "waitlisted" : "confirmed");
    } catch (err) {
      clearTimers();
      const message = err instanceof Error ? err.message : "The payment handoff did not finish.";
      setErrorMessage(message);
      if (isSoldOut(message)) {
        setStages((prev) => advance(prev, "berth", "failed", message));
        setTelemetry((current) => ({ ...current, outcome: "soldout" }));
        setPhase("soldout");
      } else if (isNoFunds(message)) {
        setStages((prev) => advance(prev, "wallet", "failed", message));
        setTelemetry((current) => ({ ...current, outcome: "error" }));
        setPhase("error");
      } else {
        setTelemetry((current) => ({ ...current, outcome: "error" }));
        setPhase("error");
      }
    }
  }

  function confirm() {
    if (!train || !active || phase === "paying" || phase === "reverify") return;
    let demo: BookingDemoOutcome | undefined =
      forced === "soldout" ? "soldout" : forced === "waitlisted" ? "waitlisted" : undefined;
    if (!demo && !apiBase) {
      const availDay = active.availability.find((d) => d.date === journeyDate);
      if (availDay?.state === "WL") demo = "soldout";
    }
    void runBooking(train.id, active.code, journeyDate, false, active.fare, demo);
  }

  async function rebook(choice: Suggestion) {
    if (choice.isWaitlist) {
      void runBooking(
        plan.trainId,
        plan.classCode,
        plan.date,
        true,
        active?.fare ?? plan.farePerPassenger,
        !apiBase ? "waitlisted" : undefined
      );
      return;
    }
    const classChanged = choice.classCode !== active?.code;
    if (classChanged) {
      setBusyKey(keyOf(choice.trainId, choice.classCode, choice.date));
      try {
        await forceArm(choice.trainId, choice.classCode, choice.date);
      } catch (err) {
        setBusyKey(null);
        setErrorMessage(err instanceof Error ? err.message : "This booking could not be armed.");
        setPhase("error");
        return;
      }
      setBusyKey(null);
    }
    updatePlan(plan.id, {
      trainId: choice.trainId,
      classCode: choice.classCode,
      date: choice.date,
      switchedFrom: classChanged ? active?.code : plan.switchedFrom,
    });
    void runBooking(choice.trainId, choice.classCode, choice.date, false, choice.farePerPassenger);
  }

  async function runSoldOutDrill() {
    if (drillBusy || state === "paying" || state === "reverify") return;
    const date = drillDate();
    const fare = drillFare(trains);
    setDrillBusy(true);
    setTelemetry((current) => ({ ...current, shardLabel: drillLabel(date) }));
    try {
      const response = await authenticatedFetch("/api/ops/race", {
        method: "POST",
        body: JSON.stringify({
          mode: "drain",
          trainId: DRILL_SHARD.trainId,
          classCode: DRILL_SHARD.classCode,
          date,
          farePerPassenger: fare,
          requests: 400,
          concurrency: 32,
        }),
      });
      if (response.body) {
        const reader = response.body.getReader();
        while (!(await reader.read()).done) {
          // Drain the NDJSON stream; progress is intentionally not rendered here.
        }
      }
    } catch {
      // The real booking below still exercises the backend's confirm-time response.
    } finally {
      setDrillBusy(false);
    }
    void runBooking(DRILL_SHARD.trainId, DRILL_SHARD.classCode, date, false, fare);
  }

  if (!train || !active) return <main data-ready="true" className="min-h-[100dvh] bg-canvas" />;
  const dateLabel = journeyDate
    ? new Date(`${journeyDate}T00:00:00`).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
      })
    : "";
  const terminal = state === "confirmed" || state === "partial" || state === "waitlisted" || state === "soldout" || state === "error";
  const showDemoControls = demoMode || isHackathonMode() || rehearsing;
  const showOpeningControl = (!rehearsing && (state === "before" || state === "payable")) || (rehearsing && terminal);
  const groupConfirmedCount = visibleGroup?.members.filter((member) => member.status === "confirmed").length ?? 0;
  const groupWaitlistedSummary = visibleGroup?.members
    .filter((member) => member.status === "waitlisted")
    .map((member) => `${member.passenger.name} is waitlisted (position ${member.waitlistPosition ?? member.result?.waitlistPosition ?? "—"})`)
    .join(" and ") ?? "";
  const groupHeadline = visibleGroup?.state === "confirmed"
    ? activePassengers.length === 2 ? "Both confirmed" : `All ${activePassengers.length} confirmed`
    : visibleGroup?.state === "partial"
      ? `${groupConfirmedCount} of ${visibleGroup.members.length} confirmed — ${groupWaitlistedSummary}`
      : activePassengers.length === 2 ? "Both waitlisted" : `All ${activePassengers.length} waitlisted`;
  const groupPnrs = visibleGroup?.members.map((member) => member.result?.pnr).filter((pnr): pnr is string => Boolean(pnr)).join(" · ") ?? "";
  const groupBerths = visibleGroup?.members
    .filter((member) => member.status === "confirmed" && member.result)
    .map((member) => `${member.result?.coach}/${member.result?.berth}`)
    .join(" · ") ?? "";

  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas text-ink">
      <AppHeader key={Math.floor(epoch / 1000)} epoch={epoch} backHref="/plans" backLabel="Your plans" subtitle={train.name} />
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="mx-auto max-w-3xl space-y-6">
          <SectionHeader
            eyebrow={`Race · ${train.id}`}
            title={<span className="whitespace-normal">{train.name}</span>}
          />

          <div className="rounded-card border border-hairline bg-surface p-5 shadow-level-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <BoardHeader name={train.name} number={train.number} />
              <span className="text-lg font-bold tabular-nums text-ink">₹{fareTotal.toLocaleString("en-IN")}</span>
            </div>
            <p className="mt-3 text-sm text-muted">
              {dateLabel} · {active.label} · {activePassengers.length} passenger{activePassengers.length === 1 ? "" : "s"}
            </p>
          </div>

          {state !== "confirmed" && state !== "partial" && state !== "waitlisted" && state !== "error" && (
            <div className="flex justify-center">
              <ArmedChip
                state={chipState}
                attemptsRemaining={chipEntitlement}
                expiresAt={chipExpiresAt}
                nowEpoch={epoch}
                queuePosition={queuePosition}
                onReArm={() => void forceArm(train.id, active.code, journeyDate)}
              />
            </div>
          )}

          {(state === "before" || state === "armed") && (
            <section className="rounded-card border border-hairline bg-surface p-6 text-center shadow-level-1 sm:p-10">
              <p className="text-sm font-medium text-muted">Countdown to Tatkal</p>
              {rehearsing && <span className="mt-3 inline-flex rounded-full border border-hairline px-3 py-1 text-xs font-medium text-muted">Rehearsal · 10:00 opening</span>}
              <DigitRoll text={countdownClock(seconds)} reduced={reduced} />
              {state === "before" && (
                <div className="mt-6">
                  <PlanHealth train={train} classCode={active.code} date={journeyDate} variant="strip" />
                </div>
              )}
            </section>
          )}

          {state !== "before" && <RaceTelemetry data={telemetry} rehearsing={rehearsing} />}

          {showDemoControls && state !== "paying" && state !== "reverify" && (
            <div className="flex flex-wrap gap-3">
              {showOpeningControl && (
                <Button
                  tone="secondary"
                  size="sm"
                  type="button"
                  onClick={() => {
                    const href = raceHref(plan.id, { rehearse: true });
                    if (rehearsing && terminal) window.location.assign(href);
                    else router.replace(href);
                  }}
                >
                  {rehearsing && terminal ? "Run again" : "Rehearse 10:00 opening"}
                </Button>
              )}
              <Button tone="secondary" size="sm" type="button" disabled={drillBusy} onClick={() => void runSoldOutDrill()}>
                {drillBusy ? "Draining drill shard…" : "Rehearse sold-out"}
              </Button>
            </div>
          )}

          {showPayable && (
            <section className="rounded-card border border-hairline bg-surface p-6 text-center shadow-level-1 sm:p-10">
              <p className="text-sm font-medium text-muted">Tatkal is open</p>
              <div className="mt-6">
                <Button
                  tone="race"
                  type="button"
                  onClick={confirm}
                  className="flex min-h-14 w-full items-center justify-center gap-2 text-lg [&_svg]:transition-transform [&_svg]:duration-150 hover:[&_svg]:translate-x-0.5"
                >
                  <span>Pay ₹{fareTotal.toLocaleString("en-IN")} now</span>
                  <ArrowRight size={20} aria-hidden="true" />
                </Button>
              </div>
            </section>
          )}

          {state === "paying" && (
            <PayStream stages={stages} amount={fareTotal} beacon={armCredentials?.beacon} />
          )}

          {state === "soldout" && (
            <div className="space-y-6">
              <PayStream stages={stages} amount={fareTotal} beacon={armCredentials?.beacon} />
              <Suggester
                suggestions={suggestions}
                passengerCount={activePassengers.length}
                onPick={rebook}
                busyKey={busyKey}
              />
            </div>
          )}

          <AnimatePresence mode="wait" initial={false}>
            {(state === "confirmed" || state === "partial" || state === "waitlisted") && visibleGroup && (
              <motion.div
                key={`group-${visibleGroup.state}`}
                variants={fadeSlideX}
                initial={reduced ? false : "enter"}
                animate="center"
                exit="exit"
                className="space-y-6"
              >
                <div className="rounded-card bg-rail p-6 text-center text-chrome shadow-level-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-chrome-muted">Your PNR</p>
                  <p className="mt-2 font-mono text-3xl tabular-nums text-board">{groupPnrs || "demo"}</p>
                  <p className="mt-2 text-sm text-chrome-muted">
                    {train.name} Â· {active.label} Â· {groupConfirmedCount} berth{groupConfirmedCount === 1 ? "" : "s"} Â· {groupBerths || "—"}
                  </p>
                </div>
                <GroupOutcome
                  group={visibleGroup}
                  headline={groupHeadline}
                  tone={visibleGroup.state === "partial" ? "caution" : visibleGroup.state === "waitlisted" ? "caution" : "success"}
                  pnrHref={(pnr) => `/pnr/${pnr}`}
                  waitlistHref={`/waitlist?train=${plan.trainId}&class=${plan.classCode}&date=${plan.date}`}
                  trainLabel={train.name}
                />
              </motion.div>
            )}

            {state === "confirmed" && !visibleGroup && (
              <motion.div
                key="confirmed"
                variants={fadeSlideX}
                initial={reduced ? false : "enter"}
                animate="center"
                exit="exit"
                className="space-y-6"
              >
                <div className="rounded-card bg-rail p-6 text-center text-chrome shadow-level-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-chrome-muted">Your PNR</p>
                  <p className="mt-2 font-mono text-3xl tabular-nums text-board">{result?.pnr ?? "demo"}</p>
                  <p className="mt-2 text-sm text-chrome-muted">
                    {train.name} · {active.label} · Coach {result?.coach || "B2"} Berth {result?.berth || 42}
                  </p>
                </div>
                <BookingOutcome
                  kind="success"
                  detail={result ? `PNR ${result.pnr} · ${result.coach}/${result.berth} · ${formatStampIST(telemetry.respondedAt ?? result.bookedAt)}` : undefined}
                  actionHref={`/pnr/${result?.pnr ?? "demo"}`}
                  onAction={() => router.push(`/pnr/${result?.pnr ?? "demo"}`)}
                />
              </motion.div>
            )}

            {state === "waitlisted" && !visibleGroup && (
              <motion.div
                key="waitlisted"
                variants={fadeSlideX}
                initial={reduced ? false : "enter"}
                animate="center"
                exit="exit"
              >
                <BookingOutcome
                  kind="waitlisted"
                  position={result?.waitlistPosition ?? 3}
                  onAction={() => router.push(`/waitlist?train=${plan.trainId}&class=${plan.classCode}&date=${plan.date}`)}
                  onSecondary={() => router.push(`/pnr/${result?.pnr ?? "WL0000000003"}`)}
                />
              </motion.div>
            )}

            {state === "error" && (
              <motion.div
                key="error"
                variants={fadeSlideX}
                initial={reduced ? false : "enter"}
                animate="center"
                exit="exit"
              >
                <BookingOutcome
                  kind="error"
                  message={errorMessage ?? undefined}
                  onAction={() => {
                    setPhase(null);
                    setErrorMessage(null);
                  }}
                />
                {heldLine && <p className="mt-3 text-center text-sm text-held">{heldLine}</p>}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </main>
  );
}

