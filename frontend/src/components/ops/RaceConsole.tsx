"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Button } from "../Button";
import { Chip } from "../Chip";
import { BerthGrid, type BerthGridItem } from "../charts/BerthGrid";
import { LatencyHistogram } from "../charts/LatencyHistogram";
import { OutcomeBar } from "../charts/OutcomeBar";
import { ThroughputChart, type ThroughputBucket } from "../charts/ThroughputChart";
import { SectionHeader } from "../landing/SectionHeader";
import { useAuthStore } from "@/lib/auth-store";
import {
  fetchTrainResults,
  runRaceDrill,
  type ConfirmedBerth,
  type LatencyBucket,
  type RaceDrillEvent,
} from "@/lib/contract";
import { DRILL_SHARD, drillDate, drillFare, drillLabel } from "@/lib/drill";
import { useBookingStore } from "@/lib/store";

export interface RaceConsoleProps {
  onRunningChange?: (running: boolean) => void;
  berths?: number;
  /** Occupied berth-legs on the drill shard (from /api/ops/dashboard); one full-route booking occupies (stops − 1) legs. */
  occupiedLegs?: number;
}

type Phase = "idle" | "arming" | "burst" | "done" | "error";

export function RaceConsole({ onRunningChange, berths = 70, occupiedLegs }: RaceConsoleProps) {
  const authStatus = useAuthStore((s) => s.status);
  const [requestCount, setRequestCount] = useState<number>(1000);
  const [targetRps, setTargetRps] = useState<number>(1000);
  const [phase, setPhase] = useState<Phase>("idle");
  const [topupNotice, setTopupNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [armTokens, setArmTokens] = useState<number>(0);
  const [armMs, setArmMs] = useState<number>(0);

  const [counters, setCounters] = useState({
    sent: 0,
    done: 0,
    inFlight: 0,
    confirmed: 0,
    soldOut: 0,
    waitlisted: 0,
    walletRejected: 0,
    reArm: 0,
    failed: 0,
    p50: 0,
    p95: 0,
    p99: 0,
    max: 0,
    achievedRps: 0,
    peakRps: 0,
    elapsedMs: 0,
  });

  const [buckets, setBuckets] = useState<ThroughputBucket[]>([]);
  const [histogram, setHistogram] = useState<LatencyBucket[]>([]);
  const [litBerths, setLitBerths] = useState<ConfirmedBerth[]>([]);
  const [duplicateKeys, setDuplicateKeys] = useState<string[]>([]);

  type DoneEvent = Extract<RaceDrillEvent, { type: "done" }>;
  const [doneResult, setDoneResult] = useState<DoneEvent | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const running = phase === "arming" || phase === "burst";

  useEffect(() => {
    onRunningChange?.(running);
  }, [running, onRunningChange]);

  const trainsQuery = useQuery({
    queryKey: ["trains"],
    queryFn: () => fetchTrainResults(),
  });

  const fare = trainsQuery.data?.trains ? drillFare(trainsQuery.data.trains) : 574;
  const date = drillDate();
  // The backend splits a shard's berths equally across boarding stations
  // (computeOriginBudgets); a full-route booking occupies (stops − 1) legs.
  const drillTrain = trainsQuery.data?.trains.find((t) => t.id === DRILL_SHARD.trainId);
  const legs = Math.max(1, (drillTrain?.schedule?.length ?? 8) - 1);
  const originBudget = drillTrain ? Math.floor(berths / legs) : null;
  const originUsed = typeof occupiedLegs === "number" ? Math.round(occupiedLegs / legs) : 0;
  const originLeft = originBudget === null ? null : Math.max(0, originBudget - originUsed);

  const handleStart = async () => {
    if (authStatus !== "warm") {
      useBookingStore.getState().openLoginMenu();
      return;
    }

    const ac = new AbortController();
    abortControllerRef.current = ac;
    setPhase("arming");
    setError(null);
    setTopupNotice(null);
    setDoneResult(null);
    setArmTokens(0);
    setArmMs(0);
    setBuckets([]);
    setHistogram([]);
    setLitBerths([]);
    setDuplicateKeys([]);
    setCounters({
      sent: 0,
      done: 0,
      inFlight: 0,
      confirmed: 0,
      soldOut: 0,
      waitlisted: 0,
      walletRejected: 0,
      reArm: 0,
      failed: 0,
      p50: 0,
      p95: 0,
      p99: 0,
      max: 0,
      achievedRps: 0,
      peakRps: 0,
      elapsedMs: 0,
    });

    try {
      await runRaceDrill(
        {
          mode: "race",
          requests: requestCount,
          targetRps,
          maxInFlight: 512,
          trainId: DRILL_SHARD.trainId,
          classCode: DRILL_SHARD.classCode,
          date,
          farePerPassenger: fare,
        },
        (event) => {
          if (event.type === "topup") {
            if (!event.ok) {
              setTopupNotice(
                event.reason ?? "wallet not topped up — rejects may be wallet holds, not fast rejects",
              );
            }
          } else if (event.type === "arm") {
            setArmTokens(event.tokens);
            setArmMs(event.armMs);
          } else if (event.type === "start") {
            setPhase("burst");
          } else if (event.type === "progress") {
            setCounters({
              sent: event.sent,
              done: event.done,
              inFlight: event.inFlight,
              confirmed: event.confirmed,
              soldOut: event.soldOut,
              waitlisted: event.waitlisted,
              walletRejected: event.walletRejected,
              reArm: event.reArm,
              failed: event.failed,
              p50: event.p50,
              p95: event.p95,
              p99: event.p99,
              max: event.max,
              achievedRps: event.achievedRps,
              peakRps: event.peakRps,
              elapsedMs: event.elapsedMs,
            });

            if (event.bucket) {
              setBuckets((prev) => [...prev, { t: event.bucket.t, done: event.bucket.done }].slice(-300));
            }
            if (event.histogram) {
              setHistogram(event.histogram);
            }
            if (event.newBerths && event.newBerths.length > 0) {
              setLitBerths((prev) => [...prev, ...event.newBerths]);
            }
          } else if (event.type === "done") {
            setCounters({
              sent: event.sent,
              done: event.done,
              inFlight: event.inFlight,
              confirmed: event.confirmed,
              soldOut: event.soldOut,
              waitlisted: event.waitlisted,
              walletRejected: event.walletRejected,
              reArm: event.reArm,
              failed: event.failed,
              p50: event.p50,
              p95: event.p95,
              p99: event.p99,
              max: event.max,
              achievedRps: event.achievedRps,
              peakRps: event.peakRps,
              elapsedMs: event.elapsedMs,
            });
            setDoneResult(event);
            if (event.duplicates && event.duplicates.length > 0) {
              setDuplicateKeys(event.duplicates.map((d) => d.key));
            }
            setPhase("done");
          } else if (event.type === "error") {
            setError(event.message);
            setPhase("error");
          }
        },
        ac.signal,
      );
    } catch (err: unknown) {
      if (ac.signal.aborted) {
        setPhase("idle");
      } else {
        setError(err instanceof Error ? err.message : "The race drill encountered an error.");
        setPhase("error");
      }
    } finally {
      abortControllerRef.current = null;
    }
  };

  const handleStop = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setPhase("idle");
  };

  const totalTarget = doneResult?.sent || requestCount;
  const progressPercent = totalTarget > 0 ? Math.min(100, Math.round((counters.sent / totalTarget) * 100)) : 0;
  const hasActivity = phase !== "idle" || counters.sent > 0 || doneResult !== null;

  return (
    <section className="rounded-card border border-hairline bg-surface p-5 shadow-level-1">
      <SectionHeader
        eyebrow="Race console"
        title="One shard, ten thousand hands"
        lead={`Fire real bookings at ${drillLabel(date)} — everyone pre-armed, then a burst at the target rate — and watch the allocator hand out every berth exactly once. Booking store: in-memory for this demo. A drained shard stays sold out until the backend restarts.`}
      />

      {originBudget !== null && (
        <p
          data-testid="origin-budget"
          className={`mt-3 text-sm font-medium ${originLeft === 0 ? "text-caution" : "text-clear"}`}
        >
          {originLeft === 0
            ? `Drill shard drained — this boarding station has used all ${originBudget} of its ${originBudget} berths, so every attempt will be fast-rejected. Restart the backend to reseed (docker compose … restart app).`
            : `Fairness budget for this boarding station: ${originLeft} of ${originBudget} berths still bookable (${berths} berths on the coach, shared equally across ${legs} boarding stations).`}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {/* Requests chips */}
        <div className="flex items-center gap-2">
          {[
            { label: "1k", value: 1000 },
            { label: "5k", value: 5000 },
            { label: "10k", value: 10000 },
          ].map((item) => (
            <Chip
              key={item.value}
              data-count={item.value}
              selected={requestCount === item.value}
              disabled={running}
              onClick={() => setRequestCount(item.value)}
            >
              {item.label}
            </Chip>
          ))}
        </div>

        {/* Target rate chips */}
        <div className="flex items-center gap-2">
          {[
            { label: "100", value: 100 },
            { label: "500", value: 500 },
            { label: "1,000", value: 1000 },
            { label: "2,000 req/s", value: 2000 },
          ].map((item) => (
            <Chip
              key={item.value}
              data-rate={item.value}
              selected={targetRps === item.value}
              disabled={running}
              onClick={() => setTargetRps(item.value)}
            >
              {item.label}
            </Chip>
          ))}
        </div>

        {authStatus !== "warm" ? (
          <Button
            tone="race"
            size="md"
            onClick={() => useBookingStore.getState().openLoginMenu()}
          >
            Sign in to run the drill
          </Button>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              tone="race"
              size="md"
              disabled={running}
              onClick={handleStart}
            >
              {phase === "arming" ? "Arming…" : phase === "burst" ? "Running…" : "Start race"}
            </Button>
            {running && (
              <Button
                tone="secondary"
                size="md"
                onClick={handleStop}
              >
                Stop
              </Button>
            )}
          </div>
        )}
      </div>

      {topupNotice && (
        <p className="mt-3 text-sm font-medium text-caution">
          {topupNotice}
        </p>
      )}

      {error && (
        <p className="mt-3 text-sm font-medium text-held">
          {error}
        </p>
      )}

      {hasActivity && (
        <div className="mt-6 space-y-6">
          {/* Progress bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-mono text-muted">
              <span>Progress</span>
              <span>
                {counters.sent} / {totalTarget} ({progressPercent}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-canvas">
              <div
                className="h-full bg-rail transition-[width] duration-150 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Stat tiles */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div data-tile="rps" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Achieved req/s</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.achievedRps}</div>
            </div>
            <div data-tile="peak" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Peak req/s</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.peakRps}</div>
            </div>
            <div data-tile="p50" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">p50 latency</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.p50} ms</div>
            </div>
            <div data-tile="p95" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">p95 latency</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.p95} ms</div>
            </div>
            <div data-tile="p99" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">p99 latency</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.p99} ms</div>
            </div>
            <div data-tile="inflight" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">In flight</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.inFlight}</div>
            </div>

            <div data-tile="sent" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Sent</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.sent}</div>
            </div>
            <div data-tile="confirmed" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Confirmed</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.confirmed}</div>
            </div>
            <div data-tile="fast-rejected" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Fast-rejected</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.soldOut}</div>
            </div>
            <div data-tile="waitlisted" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Waitlisted</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.waitlisted}</div>
            </div>
            <div data-tile="wallet" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Wallet hold</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.walletRejected}</div>
            </div>
            <div data-tile="errors" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Errors</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                {counters.reArm + counters.failed}
              </div>
            </div>
          </div>

          {/* 2-column chart grid: Throughput + Latency */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ThroughputChart buckets={buckets} targetRps={targetRps} />
            <LatencyHistogram histogram={histogram} />
          </div>

          {/* Below: OutcomeBar and BerthGrid */}
          <OutcomeBar
            confirmed={counters.confirmed}
            soldOut={counters.soldOut}
            waitlisted={counters.waitlisted}
            walletRejected={counters.walletRejected}
            failed={counters.reArm + counters.failed}
            total={counters.sent}
          />

          <BerthGrid
            berths={berths}
            lit={litBerths as BerthGridItem[]}
            duplicates={duplicateKeys}
          />

          {/* Verdict on done */}
          {doneResult && (
            <div
              role="status"
              className={`rounded-control border p-4 ${
                doneResult.duplicateBerths === 0 && (doneResult.serverOversells ?? 0) === 0
                  ? "border-clear/20 bg-clear/10 text-clear"
                  : "border-held/20 bg-held/10 text-held"
              }`}
            >
              <p className="font-semibold">
                {doneResult.duplicateBerths} double bookings across {requestCount.toLocaleString("en-IN")} requests · {doneResult.confirmed} confirmed · {doneResult.soldOut} fast-rejected · peak {doneResult.peakRps} req/s · p50 {doneResult.p50} ms
              </p>
              <p className="mt-1 text-sm">
                Duplicate berths: {doneResult.duplicateBerths} · server oversells: {doneResult.serverOversells ?? 0} · invariant holds: {doneResult.invariantOk ? "yes" : "no"}
              </p>
              <p className="mt-1 font-mono text-xs opacity-90">
                {armTokens} tokens pre-armed in {armMs} ms · burst {doneResult.burstMs} ms · mean {doneResult.meanRps} req/s
              </p>
              {doneResult.sample && doneResult.sample.length > 0 && (
                <div className="mt-3 border-t border-hairline/20 pt-2 font-mono text-xs text-muted">
                  <div className="mb-1 font-bold text-ink">Sample confirmed:</div>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
                    {doneResult.sample.map((s, idx) => (
                      <div key={idx} className="truncate">
                        {s.coach}/{s.berth} · {s.pnr} · {s.ms}ms
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
