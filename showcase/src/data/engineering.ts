import type { EvidenceStatus } from "@/types/showcase";

export interface EngineeringMetric {
  label: string;
  value: string;
  note: string;
}

export interface EngineeringSection {
  id: string;
  title: string;
  status: EvidenceStatus;
  source: string;
  summary: string;
  points: string[];
}

export interface EngineeringEnvironmentRow {
  component: string;
  state: string;
  note: string;
}

export const engineeringHero = {
  eyebrow: "Engineering report",
  title: "Measured evidence for Platform 10's booking engine",
  subtitle: "Allocator benchmarks, the live stack, failure handling, and what's still open.",
  intro: "These numbers come from allocator benchmarks and live-stack load tests, detailed in docs/09-engineering.md.",
  source: "docs/09-engineering.md",
};

export const engineeringMetrics: EngineeringMetric[] = [
  { label: "Allocator", value: "89.14 ns/op", note: "Nanoseconds per operation; 0 allocs/op on BenchmarkBookParallel." },
  { label: "Fast reject", value: "0.65 ns/op", note: "The common sold-out path stays in-process." },
  { label: "Correctness", value: "0 overlaps", note: "10,000 concurrent goroutines, 1,200 berths." },
  { label: "Live stack", value: "1k clean", note: "1,000/1,000 accepted on the live DynamoDB path; limits at 5k, 50k still open." },
  { label: "Race console", value: "1,000 req/s", note: "10,000 requests at a 1,000 req/s target, in-memory store, p50 2 ms, 0 duplicate berths." },
  { label: "Fairness", value: "100% → 11.4%", note: "Share of winners from the earliest 10% of arrivals: first-come vs randomised waves (docs/09-engineering.md)." },
];

export const engineeringSections: EngineeringSection[] = [
  {
    id: "core",
    title: "The correctness core",
    status: "implemented",
    source: "docs/09-engineering.md §2-4 · internal/alloc",
    summary:
      "Each berth is a per-segment seat occupancy record; DynamoDB backs it with a conditional write — a database write that only succeeds if the seat is still free.",
    points: [
      "Double-booking is structurally impossible on the occupancy record.",
      "Memory is a hint; DynamoDB is truth across processes.",
      "The booking path stays off Postgres and Redis during the window.",
    ],
  },
  {
    id: "drill",
    title: "The race console drill",
    status: "implemented",
    source: "frontend/src/app/api/ops/race/route.ts · internal/gateway/book.go",
    summary: "The ops page fires thousands of real bookings at one coach and checks that no berth is handed out twice.",
    points: [
      "Everyone is armed before the burst, like real travellers before 10:00.",
      "Attempts are fired at a set rate. 1,000 per second on a laptop.",
      "A sold-out coach says no from memory, before any wallet or database work.",
    ],
  },
  {
    id: "payments",
    title: "RailwayCoins and settlement safety",
    status: "implemented",
    source: "docs/09-engineering.md §6 · internal/payment · internal/booking",
    summary:
      "RailwayCoins funds move through explicit hold, capture, and release states, with settlement failures held as durable pending work.",
    points: [
      "A signed booking authorization carries payment authority through booking.",
      "Permanent RailwayCoins failures compensate and release inventory cleanly.",
      "Retryable wallet or account services (Postgres and Redis) failures recover from idempotency state.",
    ],
  },
  {
    id: "environment",
    title: "What the measured stack actually was",
    status: "implemented",
    source: "docs/09-engineering.md §8",
    summary:
      "This section states exactly what was running on the live local stack when evidence was captured.",
    points: [
      "Frontend on :3000, backend on :8080, LocalStack on :4566.",
      "Booking store is DynamoDB; account services (Postgres and Redis) handle the rest.",
      "Real train topology and synthetic users are seeded for repeatable testing.",
    ],
  },
  {
    id: "failures",
    title: "Failure handling is part of the product",
    status: "implemented",
    source: "docs/09-engineering.md §6",
    summary:
      "The system fails closed on fairness, overload, and invalid-proof boundaries, never downgrading to first-come-first-served.",
    points: [
      "Randomized admission returns Retry-After instead of skipping the queue.",
      "Bounded settlement declines extra work with a clear retry signal.",
      "Final chart preparation promotes the waitlist once, then closes the shard.",
    ],
  },
  {
    id: "proof-gaps",
    title: "What is still open",
    status: "planned",
    source: "docs/09-engineering.md §10",
    summary:
      "The allocator is proven under benchmark and load-test conditions; hosted production-scale proof is not yet complete.",
    points: [
      "A credible distributed 50k proof on the full stack is still open.",
      "A booking drill with account services (Postgres and Redis) down remains a gate.",
      "Hosted bot win-rate and bot-fairness Jain results are not yet measured.",
    ],
  },
];

export const engineeringEnvironment: EngineeringEnvironmentRow[] = [
  { component: "Trains", state: "50 production-like trains", note: "4,378 Tatkal berths across 3,175 stations and 17 zones" },
  { component: "Users", state: "50,006 synthetic accounts", note: "Passengers, consent records, booking history and KYC distributions" },
  { component: "Booking store", state: "LocalStack DynamoDB", note: "Real booking path, with Streams and S3 snapshots" },
  { component: "Account services", state: "Postgres + Redis", note: "Users, OTP, revocation and wallet; isolated from booking commit" },
  { component: "Policy", state: "order=randomised", note: "Randomized admission enabled so fairness is enforceable, not decorative" },
];

export const engineeringDocMap = [
  {
    title: "Research dossier",
    path: "docs/01-research-dossier.md",
    summary: "Source material: IRCTC failures, comparable systems, and the case for change.",
  },
  {
    title: "How it works",
    path: "docs/02-how-it-works.md",
    summary: "Domain basics: berths, journey segments, and selling one berth twice safely.",
  },
  {
    title: "High-level design",
    path: "docs/03-hld.md",
    summary: "Implementation shape: admission, fairness, allocator, storage, wallet, waitlist, deployment.",
  },
  {
    title: "International comparison",
    path: "docs/04-international-comparison.md",
    summary: "Which rationing ideas we borrowed, and which we rejected.",
  },
  {
    title: "India compliance",
    path: "docs/05-india-compliance.md",
    summary: "DPDP, Aadhaar, consent, and why the repo uses synthetic, hashed identities.",
  },
  {
    title: "Japan and Switzerland",
    path: "docs/06-japan-switzerland.md",
    summary: "Operational lessons from systems that avoid the IRCTC-style scramble.",
  },
  {
    title: "Storage architecture",
    path: "docs/07-storage-architecture.md",
    summary: "Why DynamoDB holds write truth while Postgres and Redis run account services.",
  },
  {
    title: "Bot defence",
    path: "docs/08-bot-defence.md",
    summary: "Randomized admission, proof binding, beacon timing, and removing the bot's edge.",
  },
  {
    title: "Engineering report",
    path: "docs/09-engineering.md",
    summary: "Measured numbers, failure handling, environment notes, and remaining proof work.",
  },
];
