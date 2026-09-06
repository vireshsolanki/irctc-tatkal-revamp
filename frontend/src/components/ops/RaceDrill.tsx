"use client";

import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Button } from "../Button";
import { Chip } from "../Chip";
import { SectionHeader } from "../landing/SectionHeader";
import { useAuthStore } from "@/lib/auth-store";
import { fetchTrainResults, runRaceDrill, type RaceDrillEvent } from "@/lib/contract";
import { DRILL_SHARD, drillDate, drillFare } from "@/lib/drill";
import { useBookingStore } from "@/lib/store";

export function RaceDrill() {
  const authStatus = useAuthStore((s) => s.status);
  const [requestCount, setRequestCount] = useState<number>(1000);
  const [running, setRunning] = useState<boolean>(false);
  const [topupNotice, setTopupNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [counters, setCounters] = useState({
    sent: 0,
    confirmed: 0,
    soldOut: 0,
    waitlisted: 0,
    walletRejected: 0,
    reArm: 0,
    failed: 0,
    p50: 0,
    p95: 0,
    max: 0,
    elapsedMs: 0,
  });

  type DoneEvent = Extract<RaceDrillEvent, { type: "done" }>;
  const [doneResult, setDoneResult] = useState<DoneEvent | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const trainsQuery = useQuery({
    queryKey: ["trains"],
    queryFn: () => fetchTrainResults(),
  });

  const fare = trainsQuery.data?.trains ? drillFare(trainsQuery.data.trains) : 574;
  const date = drillDate();

  const handleStart = async () => {
    if (authStatus !== "warm") {
      useBookingStore.getState().openLoginMenu();
      return;
    }

    const ac = new AbortController();
    abortControllerRef.current = ac;
    setRunning(true);
    setError(null);
    setTopupNotice(null);
    setDoneResult(null);
    setCounters({
      sent: 0,
      confirmed: 0,
      soldOut: 0,
      waitlisted: 0,
      walletRejected: 0,
      reArm: 0,
      failed: 0,
      p50: 0,
      p95: 0,
      max: 0,
      elapsedMs: 0,
    });

    try {
      await runRaceDrill(
        {
          mode: "race",
          requests: requestCount,
          concurrency: 64,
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
          } else if (event.type === "progress") {
            setCounters({
              sent: event.sent,
              confirmed: event.confirmed,
              soldOut: event.soldOut,
              waitlisted: event.waitlisted,
              walletRejected: event.walletRejected,
              reArm: event.reArm,
              failed: event.failed,
              p50: event.p50,
              p95: event.p95,
              max: event.max,
              elapsedMs: event.elapsedMs,
            });
          } else if (event.type === "done") {
            setCounters({
              sent: event.sent,
              confirmed: event.confirmed,
              soldOut: event.soldOut,
              waitlisted: event.waitlisted,
              walletRejected: event.walletRejected,
              reArm: event.reArm,
              failed: event.failed,
              p50: event.p50,
              p95: event.p95,
              max: event.max,
              elapsedMs: event.elapsedMs,
            });
            setDoneResult(event);
            setRunning(false);
          } else if (event.type === "error") {
            setError(event.message);
            setRunning(false);
          }
        },
        ac.signal,
      );
    } catch (err: unknown) {
      if (ac.signal.aborted) {
        // user aborted
      } else {
        setError(err instanceof Error ? err.message : "The race drill encountered an error.");
      }
    } finally {
      setRunning(false);
      abortControllerRef.current = null;
    }
  };

  const handleStop = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setRunning(false);
  };

  const totalTarget = doneResult?.sent || requestCount;
  const progressPercent = totalTarget > 0 ? Math.min(100, Math.round((counters.sent / totalTarget) * 100)) : 0;
  const currentRps =
    doneResult?.throughputRps ??
    (counters.elapsedMs > 0 ? Number((counters.sent / (counters.elapsedMs / 1000)).toFixed(1)) : 0);

  const hasActivity = running || counters.sent > 0 || doneResult !== null;

  return (
    <section className="rounded-card border border-hairline bg-surface p-5 shadow-level-1">
      <SectionHeader
        eyebrow="Race drill"
        title="One shard, a thousand hands"
        lead={`Fire real bookings at ${DRILL_SHARD.trainId} · ${DRILL_SHARD.classCode} · ${date} and watch the allocator hand out every berth exactly once. A drained shard stays sold out until the backend restarts.`}
      />

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          {[100, 500, 1000].map((count) => (
            <Chip
              key={count}
              data-count={count}
              selected={requestCount === count}
              disabled={running}
              onClick={() => setRequestCount(count)}
            >
              {count}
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
              {running ? "Running…" : "Start race"}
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
        <div className="mt-6 space-y-5">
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

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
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
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Wallet</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">{counters.walletRejected}</div>
            </div>
            <div data-tile="errors" className="rounded-control border border-hairline bg-canvas p-3">
              <div className="text-xs font-medium uppercase tracking-wider text-muted">Errors</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-ink">
                {counters.reArm + counters.failed}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-muted">
            <div>
              {counters.p50} · {counters.p95} · {counters.max} ms
            </div>
            <div className="flex items-center gap-4">
              <span>{(counters.elapsedMs / 1000).toFixed(1)}s</span>
              <span>{currentRps} req/s</span>
            </div>
          </div>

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
                {doneResult.duplicateBerths} double bookings across {doneResult.sent} requests · {doneResult.confirmed} confirmed · {doneResult.soldOut} fast-rejected · p50 {doneResult.p50} ms
              </p>
              <p className="mt-1 text-sm">
                Duplicate berths: {doneResult.duplicateBerths} · server oversells: {doneResult.serverOversells ?? 0} · invariant holds: {doneResult.invariantOk ? "yes" : "no"}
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
