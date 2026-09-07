import { authenticatedFetch } from "@/lib/auth";

export type AvailabilityState = "AVL" | "RAC" | "WL" | "CLOSED";

export interface AvailabilityDay {
  date: string;
  state: AvailabilityState;
  value: string;
  confirmChance: number | null;
}

export interface TrainClass {
  code: string;
  label: string;
  fare: number;
  availability: AvailabilityDay[];
}

export interface ScheduleStation {
  code: string;
  name: string;
  time: string;
  dayOffset: number;
}

export interface Train {
  id: string;
  number: string;
  name: string;
  from: string;
  to: string;
  departure: string;
  arrival: string;
  duration: string;
  runsOn: number[];
  illustrative: true;
  classes: TrainClass[];
  schedule: ScheduleStation[];
}

export interface TrainsResponse { trains: Train[]; generatedAt: number; }
export interface ApiError { message: string; recovery: string; retryAfter?: number; }

export interface CaptchaChallenge {
  challengeId: string;
  expiresAt: number;
  visualUrl: string;
  audioUrl: string;
}

export interface LoginRequest {
  loginId: string;
  password: string;
  captchaId: string;
  captchaAnswer: string;
}

export interface AuthTokens {
  access: string;
  refresh: string;
  expiresAt: number;
}

export interface Passenger { id: string; name: string; age: number; type: string; }
export interface PaymentMethod { id: string; label: string; detail: string; }
export interface SavedRoute { label: string; from: string; to: string; }
export interface WalletBalanceResponse {
  userId: string;
  availablePaise: number;
  heldPaise: number;
  currency: string;
}
export interface TatkalWindowResponse {
  trainId: string;
  classCode: string;
  date: string;
  bookingDate: string;
  opensAt: number;
  closesAt: number;
  state: "upcoming" | "open" | "closed";
  source: string;
  rule: string;
}

export type BookingStatus = "confirmed" | "waitlisted";

/** Demo-only outcome hint the mock booking path honours. The real backend uses a
 * tolerant JSON decoder and ignores this field, so it is safe on the wire. */
export type BookingDemoOutcome = "soldout" | "waitlisted";

export interface BookingRequest {
  trainId: string;
  classCode: string;
  date: string;
  passengers: Passenger[];
  paymentMethodId: string;
  farePerPassenger: number;
  fail?: boolean;
  token?: string;
  proof?: string;
  idempotencyKey?: string;
  autoWaitlist?: boolean;
  demoState?: BookingDemoOutcome;
}

export type SessionState = "warm" | "refreshing" | "expired";
export interface SessionResponse { state: SessionState; expiresAt: number; token?: string; }

export interface ArmRequest { trainId: string; classCode: string; date: string; }
export interface ArmResponse {
  token: string;
  beacon: string;
  expiresAt: number;
  /** Booking-token use budget (entitlement). Surfaced by the ArmedChip as "N attempts". */
  entitlement: number;
  /** Fairness-lottery wave slot under the randomised order policy (0 under arrival policy). */
  queuePosition?: number;
}

export interface PnrPassenger { name: string; type: string; fare: number; }
export interface PnrResponse {
  pnr: string;
  trainId: string;
  trainName: string;
  trainNumber: string;
  classCode: string;
  quota: string;
  date: string;
  from: string;
  to: string;
  departure: string;
  arrival: string;
  status: BookingStatus;
  coach: string;
  berth: number;
  waitlistPosition?: number;
  passengers: PnrPassenger[];
  fare: number;
  bookedAt: number;
}

export interface BookingResult {
  pnr: string;
  trainId: string;
  classCode: string;
  date: string;
  quota: string;
  passengerCount: number;
  fare: number;
  status: BookingStatus;
  coach: string;
  berth: number;
  waitlistPosition?: number;
  bookedAt: number;
}

export const apiBase = process.env.NEXT_PUBLIC_API_BASE ?? "";

export function apiUrl(path: string, params?: URLSearchParams | string): string {
  const query = params ? `?${params.toString()}` : "";
  return `${apiBase}${path}${query}`;
}

export async function fetchTrains(params?: URLSearchParams | string): Promise<TrainsResponse> {
  const response = await fetch(apiUrl("/api/trains", params));
  if (!response.ok) {
    const error = await response.json().catch(() => null) as ApiError | null;
    throw new Error(error?.message ?? "Availability could not be loaded.");
  }
  return response.json() as Promise<TrainsResponse>;
}

export async function fetchTime(now?: string | null): Promise<number> {
  const params = now ? new URLSearchParams({ now }) : undefined;
  const response = await fetch(apiUrl("/api/time", params));
  if (!response.ok) throw new Error("Server time could not be loaded.");
  const data = await response.json() as { epoch: number };
  return data.epoch;
}

export async function submitBooking(request: BookingRequest): Promise<BookingResult> {
  if (apiBase) {
    const response = await authenticatedFetch(apiUrl("/api/book"), { method: "POST", body: JSON.stringify(request) });
    if (!response.ok) {
      const error = await response.json().catch(() => null) as ApiError | null;
      throw new Error(error?.message ?? "The payment handoff did not finish.");
    }
    return response.json() as Promise<BookingResult>;
  }
  await new Promise((resolve) => setTimeout(resolve, 650));
  if (request.fail) {
    throw new Error("The payment handoff did not finish.");
  }
  // Demo-only outcomes so the suggester and waitlist paths verify offline.
  if (request.demoState === "soldout") {
    throw new Error("Seats for this train were taken at confirm time.");
  }
  const base = {
    pnr: request.demoState === "waitlisted" ? "WL0000000003" : "demo",
    trainId: request.trainId,
    classCode: request.classCode,
    date: request.date,
    quota: "Tatkal",
    passengerCount: request.passengers.length,
    fare: request.farePerPassenger * request.passengers.length,
    bookedAt: Date.now(),
  };
  if (request.demoState === "waitlisted") {
    return { ...base, status: "waitlisted", coach: "", berth: 0, waitlistPosition: 3 };
  }
  return { ...base, status: "confirmed", coach: "B2", berth: 42 };
}

function authHeaders(token?: string): HeadersInit | undefined {
  return token ? { authorization: `Bearer ${token}` } : undefined;
}

export async function fetchSession(token?: string): Promise<SessionResponse> {
  const response = await fetch(apiUrl("/api/session"), { headers: authHeaders(token) });
  if (!response.ok) throw new Error("Session state could not be loaded.");
  return response.json() as Promise<SessionResponse>;
}

export async function refreshSession(token?: string): Promise<SessionResponse> {
  const response = await fetch(apiUrl("/api/session"), { method: "POST", headers: authHeaders(token) });
  if (!response.ok) {
    const error = await response.json().catch(() => null) as ApiError | null;
    throw new Error(error?.message ?? "Session state could not be refreshed.");
  }
  return response.json() as Promise<SessionResponse>;
}

export async function armBooking(request: ArmRequest): Promise<ArmResponse> {
  const response = await authenticatedFetch(apiUrl("/api/arm"), { method: "POST", body: JSON.stringify(request) });
  if (!response.ok) {
    const error = await response.json().catch(() => null) as ApiError | null;
    throw new Error(error?.message ?? "This booking could not be armed.");
  }
  return response.json() as Promise<ArmResponse>;
}

export async function computeBeaconProof(beacon: string, token: string, idempotencyKey: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${beacon}\u0000${token}\u0000${idempotencyKey}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function fetchPnr(pnr: string): Promise<PnrResponse> {
  const response = await authenticatedFetch(apiUrl(`/api/pnr/${encodeURIComponent(pnr)}`));
  if (!response.ok) {
    const error = await response.json().catch(() => null) as ApiError | null;
    throw new Error(error?.message ?? "This reservation chart could not be loaded.");
  }
  return response.json() as Promise<PnrResponse>;
}

export async function fetchWalletBalance(): Promise<WalletBalanceResponse> {
  const response = await authenticatedFetch(apiUrl("/api/wallet"));
  if (!response.ok) {
    const error = await response.json().catch(() => null) as ApiError | null;
    throw new Error(error?.message ?? "RailWallet could not be loaded.");
  }
  return response.json() as Promise<WalletBalanceResponse>;
}

export async function fetchTatkalWindow(trainId: string, classCode: string, date: string): Promise<TatkalWindowResponse> {
  const params = new URLSearchParams({ trainId, classCode, date });
  const response = await fetch(apiUrl("/api/window", params));
  if (!response.ok) {
    const error = await response.json().catch(() => null) as ApiError | null;
    throw new Error(error?.message ?? "Tatkal window details could not be loaded.");
  }
  return response.json() as Promise<TatkalWindowResponse>;
}

export function stationLabel(name: string): string {
  return name.toLowerCase().replace(/(^|\s)\S/g, (character) => character.toUpperCase());
}

export function stationCode(train: Train, which: "from" | "to"): string {
  const name = which === "from" ? train.from : train.to;
  const station = train.schedule.find((item) => item.name.toUpperCase() === name.toUpperCase());
  return station?.code ?? name;
}

export function findTrain(trains: Train[], id: string | null | undefined): Train | undefined {
  return trains.find((train) => train.id === id);
}

export function findClass(train: Train, code: string | null | undefined): TrainClass {
  return train.classes.find((item) => item.code === code) ?? train.classes[0];
}

export interface OpsModeMetrics {
  requests: number;
  reqPerSecond: number;
  allocations: number;
  rejects: number;
  oversells: number;
  ticketsSold: number;
  paymentFailures: number;
  compensations: number;
  /** Bot-defence: bookings blocked at proof/token verification (401 re-arm). */
  verificationRejects: number;
}

export interface OpsLedgerEntry { id: string; pnr: string; type: string; amountRupees: number; at: number; }

export interface OpsMetrics {
  legacy: OpsModeMetrics;
  revamp: OpsModeMetrics;
  overall: OpsModeMetrics;
  jainIndex: number;
  stationCounts: Record<string, number>;
  invariantOk: boolean;
  reconciliationOk: boolean;
  ledgerEntries: OpsLedgerEntry[];
}

export interface OpsShard {
  key: string;
  trainNumber: string;
  classCode: string;
  journeyDate: string;
  updatedAt: number;
  sequence: number;
  occupiedLegs: number;
  berths: number;
  defaultStrategy: string;
  frozen: boolean;
}

export interface OpsDashboard {
  metrics: OpsMetrics;
  shards: OpsShard[];
  reconciliation: { ok: boolean; entries: OpsLedgerEntry[] };
  generatedAt: number;
}

export interface FragmentationRow {
  berth: number;
  coach: string;
  seat: number;
  occupancy: string;
  usedLegs: number;
  freeLegs: number;
}

export interface FragmentationResponse {
  trainId: string;
  trainName: string;
  classCode: string;
  date: string;
  legs: string[];
  rows: FragmentationRow[];
  generatedAt: number;
}

export type WaitlistStatus = "waitlisted" | "pending_payment" | "chart_frozen";

export interface WaitlistEntry {
  pnr?: string;
  position: number;
  status: WaitlistStatus;
  from: string;
  to: string;
  amountRupees: number;
  requestedAt: number;
  lastUpdatedAt: number;
}

export interface WaitlistResponse {
  trainId: string;
  classCode: string;
  date: string;
  entries: WaitlistEntry[];
  generatedAt: number;
}

function mergeParams(base: Record<string, string>, extra?: URLSearchParams | string): URLSearchParams {
  const merged = new URLSearchParams(base);
  const extraParams = typeof extra === "string" ? new URLSearchParams(extra) : extra;
  extraParams?.forEach((value, key) => merged.set(key, value));
  return merged;
}

export async function fetchOpsDashboard(params?: URLSearchParams | string): Promise<OpsDashboard> {
  const response = await fetch(apiUrl("/api/ops/dashboard", params));
  if (!response.ok) {
    const error = await response.json().catch(() => null) as ApiError | null;
    throw new Error(error?.message ?? "The ops feed could not be loaded.");
  }
  return response.json() as Promise<OpsDashboard>;
}

export async function fetchFragmentation(trainId: string, classCode: string, date: string, params?: URLSearchParams | string): Promise<FragmentationResponse> {
  const query = mergeParams({ train: trainId, class: classCode, date }, params);
  const response = await fetch(apiUrl("/api/ops/fragmentation", query));
  if (!response.ok) {
    const error = await response.json().catch(() => null) as ApiError | null;
    throw new Error(error?.message ?? "The fragmentation map could not be loaded.");
  }
  return response.json() as Promise<FragmentationResponse>;
}

export async function fetchWaitlist(trainId: string, classCode: string, date: string, params?: URLSearchParams | string): Promise<WaitlistResponse> {
  const query = mergeParams({ train: trainId, class: classCode, date }, params);
  const response = await fetch(apiUrl("/api/ops/waitlist", query));
  if (!response.ok) {
    const error = await response.json().catch(() => null) as ApiError | null;
    throw new Error(error?.message ?? "The waitlist could not be loaded.");
  }
  return response.json() as Promise<WaitlistResponse>;
}

// ---------------------------------------------------------------------------
// Phase 2 (planner) additions — additive only; existing types above never change.
// Backend shapes: PRD.md §6.1. Planner service shapes: src/agent/schemas.ts.
// ---------------------------------------------------------------------------

export interface Station {
  code: string;
  name: string;
  nameHi?: string;
  nameGu?: string;
  city?: string;
  aliases: string[];
}
export interface StationsResponse { stations: Station[]; }

export interface ReliabilitySummary { avgDelayMin: number; onTimePct: number; }
export interface DemandSummary { planned: number; seats: number; }

export interface TrainClassResult extends TrainClass { tatkalCharge?: number; }

/** `GET /api/trains` result: the existing `Train` plus the planner fields. */
export interface TrainResult extends Omit<Train, "classes"> {
  classes: TrainClassResult[];
  zone?: string;
  distanceKm?: number;
  category?: string;
  fromCode?: string;
  toCode?: string;
  boardingStation?: string;
  alightingStation?: string;
  durationMin?: number;
  isSpecial?: boolean;
  specialReason?: string;
  reliability?: ReliabilitySummary;
  demand?: DemandSummary;
}
export interface TrainResultsResponse { trains: TrainResult[]; generatedAt: number; }

export interface ReliabilityRecordResponse {
  trainNumber: string;
  category: string;
  isSpecial: boolean;
  specialReason?: string;
  avgDelayMin: number;
  p90DelayMin: number;
  onTimePct30d: number;
  seasonalRisk: { fogDecJan: number; monsoonJunSep: number; festivalOctNov: number };
  worstSegment?: string;
  sampleDays: number;
  asOf: string;
  source: "synthetic-v1";
  illustrative: true;
}

export interface ConfirmationResponse {
  state: AvailabilityState;
  waitlistPosition?: number;
  probability: number;
  confidence: "low" | "medium" | "high";
  basis: Record<string, string | number | boolean>;
}

export interface DemandResponse { planned: number; seats: number; ratio: number; }

export interface PlanCreateRequest {
  trainId: string;
  classCode: string;
  date: string;
  fromCode: string;
  toCode: string;
  passengerIds: string[];
  paymentMethodId: string;
  farePerPassenger: number;
  fallbackOrder: string[];
  origin: { sessionId: string; language: string };
}

export interface SavedPlan extends PlanCreateRequest {
  id: string;
  status: string;
  createdAt: number;
}

/** `GET /api/ops/agent` (served by the Next.js planner service, not the Go gateway). */
export interface AgentOpsSummary {
  sessions24h: number;
  turns24h: number;
  toolCalls24h: number;
  p50TurnMs: number;
  groundingRejections: number;
  fallbacks: number;
  sttSeconds: number;
  generatedAt: number;
}

async function readError(response: Response, fallback: string): Promise<Error> {
  const error = await response.json().catch(() => null) as ApiError | null;
  const err = new Error(error?.message ?? fallback) as Error & { retryAfter?: number; status?: number };
  err.retryAfter = error?.retryAfter;
  err.status = response.status;
  return err;
}

export async function fetchStations(q: string, limit = 5): Promise<StationsResponse> {
  const params = new URLSearchParams({ q, limit: String(limit) });
  const response = await fetch(apiUrl("/api/stations", params));
  if (!response.ok) throw await readError(response, "Stations could not be loaded.");
  return response.json() as Promise<StationsResponse>;
}

/** Same endpoint as `fetchTrains`, typed with the planner fields. */
export async function fetchTrainResults(params?: URLSearchParams | string): Promise<TrainResultsResponse> {
  const response = await fetch(apiUrl("/api/trains", params));
  if (!response.ok) throw await readError(response, "Availability could not be loaded.");
  return response.json() as Promise<TrainResultsResponse>;
}

export async function fetchReliability(trainNumber: string): Promise<ReliabilityRecordResponse> {
  const response = await fetch(apiUrl(`/api/trains/${encodeURIComponent(trainNumber)}/reliability`));
  if (!response.ok) throw await readError(response, "Reliability could not be loaded.");
  return response.json() as Promise<ReliabilityRecordResponse>;
}

export async function fetchConfirmation(trainNumber: string, query: { date: string; classCode: string; quota?: string }): Promise<ConfirmationResponse> {
  const params = new URLSearchParams({ date: query.date, classCode: query.classCode, quota: query.quota ?? "TQ" });
  const response = await fetch(apiUrl(`/api/trains/${encodeURIComponent(trainNumber)}/confirmation`, params));
  if (!response.ok) throw await readError(response, "Confirmation odds could not be loaded.");
  return response.json() as Promise<ConfirmationResponse>;
}

export async function fetchDemand(trainNumber: string, query: { date: string; classCode: string }): Promise<DemandResponse> {
  const params = new URLSearchParams({ date: query.date, classCode: query.classCode });
  const response = await fetch(apiUrl(`/api/trains/${encodeURIComponent(trainNumber)}/demand`, params));
  if (!response.ok) throw await readError(response, "Demand could not be loaded.");
  return response.json() as Promise<DemandResponse>;
}

export async function createSavedPlan(request: PlanCreateRequest, idempotencyKey: string): Promise<SavedPlan> {
  const response = await authenticatedFetch(apiUrl("/api/plans"), {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw await readError(response, "This plan could not be saved.");
  return response.json() as Promise<SavedPlan>;
}

export async function fetchSavedPlan(id: string): Promise<SavedPlan> {
  const response = await authenticatedFetch(apiUrl(`/api/plans/${encodeURIComponent(id)}`));
  if (!response.ok) throw await readError(response, "This plan could not be loaded.");
  return response.json() as Promise<SavedPlan>;
}

export async function fetchAgentOps(): Promise<AgentOpsSummary> {
  const response = await fetch("/api/ops/agent", { cache: "no-store" });
  if (!response.ok) throw await readError(response, "The planner summary could not be loaded.");
  return response.json() as Promise<AgentOpsSummary>;
}

export interface RaceDrillRequest {
  mode: "race" | "drain";
  requests?: number;
  targetRps?: number;
  maxInFlight?: number;
  concurrency?: number;
  trainId: string;
  classCode: string;
  date: string;
  farePerPassenger: number;
}

export interface LatencyBucket {
  le: number | null;
  confirmed: number;
  rejected: number;
}

export interface ProgressBucket {
  t: number;
  sent: number;
  done: number;
  confirmed: number;
  rejected: number;
}

export interface ConfirmedBerth {
  coach: string;
  berth: number;
  pnr: string;
  ms: number;
}

export type RaceDrillEvent =
  | { type: "topup"; ok: boolean; amountPaise?: number; reason?: string }
  | { type: "arm"; tokens: number; armMs: number }
  | {
      type: "start";
      requests: number;
      targetRps: number;
      maxInFlight: number;
      shard: { trainId: string; classCode: string; date: string };
      startedAt: number;
    }
  | {
      type: "progress";
      elapsedMs: number;
      sent: number;
      done: number;
      inFlight: number;
      confirmed: number;
      soldOut: number;
      waitlisted: number;
      walletRejected: number;
      reArm: number;
      failed: number;
      p50: number;
      p95: number;
      p99: number;
      max: number;
      achievedRps: number;
      peakRps: number;
      bucket: ProgressBucket;
      histogram: LatencyBucket[];
      newBerths: ConfirmedBerth[];
    }
  | {
      type: "done";
      elapsedMs: number;
      sent: number;
      done: number;
      inFlight: number;
      confirmed: number;
      soldOut: number;
      waitlisted: number;
      walletRejected: number;
      reArm: number;
      failed: number;
      p50: number;
      p95: number;
      p99: number;
      max: number;
      achievedRps: number;
      burstMs: number;
      meanRps: number;
      peakRps: number;
      httpCallsPerSec: number;
      throttledTicks: number;
      duplicateBerths: number;
      duplicates: Array<{ key: string; count: number }>;
      serverOversells: number | null;
      invariantOk: boolean | null;
      serverRequests: number | null;
      serverRejects: number | null;
      sample: ConfirmedBerth[];
    }
  | { type: "error"; message: string };

export async function runRaceDrill(
  request: RaceDrillRequest,
  onEvent: (e: RaceDrillEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await authenticatedFetch("/api/ops/race", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as ApiError | null;
    throw new Error(error?.message ?? `Race drill failed with status ${response.status}`);
  }
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed) {
          onEvent(JSON.parse(trimmed) as RaceDrillEvent);
        }
      }
    }
    if (done) break;
  }
  if (buffer.trim()) {
    onEvent(JSON.parse(buffer.trim()) as RaceDrillEvent);
  }
}


