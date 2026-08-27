"use client";

import { useEffect, useRef, useState } from "react";
import { apiBase, fetchSession, fetchTime, refreshSession, type SessionState } from "./contract";
import { useBookingStore } from "./store";

/** Current epoch, offset-corrected against the server clock. Frozen under `?now=` for the verify harness. */
export function useServerClock(initialEpoch: number, frozenNow?: string): number {
  const [epoch, setEpoch] = useState(initialEpoch);

  useEffect(() => {
    if (frozenNow) return;
    const timer = window.setInterval(() => setEpoch((current) => current + 1000), 1000);
    return () => window.clearInterval(timer);
  }, [frozenNow]);

  useEffect(() => {
    if (frozenNow || !apiBase) return;
    let cancelled = false;
    const sync = () => {
      fetchTime().then((serverEpoch) => {
        if (!cancelled) setEpoch(serverEpoch);
      }).catch(() => {
        // clock falls back to local ticking
      });
    };
    sync();
    window.addEventListener("focus", sync);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", sync);
    };
  }, [frozenNow]);

  return frozenNow ? initialEpoch : epoch;
}

type Phase = "before" | "pinging" | "hardStop";

function phaseOf(nowEpoch: number, raceEpoch: number): Phase {
  const pingStart = raceEpoch - 10 * 60_000;
  const hardStop = raceEpoch - 5_000;
  if (nowEpoch >= hardStop) return "hardStop";
  if (nowEpoch >= pingStart) return "pinging";
  return "before";
}

/** Session heartbeat: pings and silently refreshes the arm token near race time. No-op (always warm) in mock mode. */
export function useSessionHeartbeat(raceEpoch: number, nowEpoch: number): { state: SessionState } {
  const [state, setState] = useState<SessionState>("warm");
  const { armCredentials, setArmCredentials } = useBookingStore();
  const refreshStartedRef = useRef(false);
  const nowRef = useRef(nowEpoch);
  nowRef.current = nowEpoch;

  const phase = apiBase ? phaseOf(nowEpoch, raceEpoch) : "before";
  const token = armCredentials?.token;

  useEffect(() => {
    if (!apiBase || phase !== "pinging" || !token) return;
    let cancelled = false;
    const ping = () => {
      fetchSession(token).then((response) => {
        if (!cancelled) setState(response.state);
      }).catch(() => {
        // heartbeat miss: leave the last known state in place
      });
    };
    ping();
    const interval = window.setInterval(ping, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [phase, token]);

  useEffect(() => {
    if (!apiBase || refreshStartedRef.current) return;
    const credentials = armCredentials;
    if (!credentials) return;
    const hardStop = raceEpoch - 5_000;
    const refreshAt = raceEpoch - 6 * 60_000;
    if (nowEpoch >= hardStop || nowEpoch < refreshAt) return;

    const windowStart = raceEpoch - 5 * 60_000;
    const windowEnd = raceEpoch + 15 * 60_000;
    if (credentials.expiresAt < windowStart || credentials.expiresAt > windowEnd) {
      refreshStartedRef.current = true;
      return;
    }

    refreshStartedRef.current = true;
    setState("refreshing");
    refreshSession(credentials.token)
      .then((response) => {
        if (nowRef.current >= hardStop) return;
        setArmCredentials({ token: response.token ?? credentials.token, beacon: credentials.beacon, expiresAt: response.expiresAt });
        setState("warm");
      })
      .catch(() => setState("expired"));
  }, [nowEpoch, raceEpoch, armCredentials, setArmCredentials]);

  return { state: apiBase ? state : "warm" };
}
