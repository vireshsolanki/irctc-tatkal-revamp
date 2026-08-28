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
  title: "Measured claims, real environment, and the gaps still open.",
  intro:
    "This screen condenses the repo's engineering docs into one evaluator-friendly briefing. It uses the current repository claims from Friday, August 28, 2026 instead of hand-waving the hard parts.",
  source: "docs/09-engineering.md · AGENTS.md",
};

export const engineeringMetrics: EngineeringMetric[] = [
  { label: "Allocator", value: "89.14 ns/op", note: "0 allocs/op on BenchmarkBookParallel" },
  { label: "Fast reject", value: "0.65 ns/op", note: "The common sold-out path stays in-process" },
  { label: "Correctness", value: "0 overlaps", note: "10,000 concurrent goroutines, 1,200 berths" },
  { label: "Burst proof", value: "20k users", note: "2,143 req/s, 0 duplicate PNRs in docs/09" },
];

export const engineeringSections: EngineeringSection[] = [
  {
    id: "core",
    title: "The correctness core",
    status: "implemented",
    source: "AGENTS.md · docs/09-engineering.md §2-4",
    summary:
      "A berth is modeled as one 64-bit leg mask. In-process allocation is the fast filter; DynamoDB conditional writes are the distributed collision gate.",
    points: [
      "Double-booking becomes unrepresentable on the occupancy word.",
      "Memory is a hint; DynamoDB is truth across processes.",
      "The booking path stays off Postgres and Redis during the Tatkal window.",
    ],
  },
  {
    id: "payments",
    title: "RailWallet and settlement safety",
    status: "implemented",
    source: "docs/09-engineering.md §6 · internal/payment · internal/booking",
    summary:
      "Wallet funds move through explicit hold, capture, and release states. Temporary settlement failures now stay durable as pending work instead of immediately dropping the booking.",
    points: [
      "A signed spend authorization carries payment authority into the booking path.",
      "Permanent wallet failures compensate and release inventory cleanly.",
      "Retryable wallet or account-plane failures recover from durable idempotency state.",
    ],
  },
  {
    id: "environment",
    title: "What the measured stack actually was",
    status: "implemented",
    source: "AGENTS.md §Where we are · docs/09-engineering.md §8",
    summary:
      "The repository now includes a live local stack, not only in-memory proofs. The showcase calls out exactly what was running when the evidence was captured.",
    points: [
      "Frontend on :3000, backend on :8080, LocalStack on :4566.",
      "Booking store set to DynamoDB, with Postgres and Redis available for the account plane.",
      "Real train topology and synthetic user population are seeded for repeatable testing.",
    ],
  },
  {
    id: "failures",
    title: "Failure handling is part of the product",
    status: "implemented",
    source: "docs/09-engineering.md §6",
    summary:
      "The system fails closed on fairness, overload, and invalid proof boundaries. It does not silently downgrade back to first-come-first-served.",
    points: [
      "Admission waves return Retry-After instead of skipping the queue.",
      "Bounded settlement exposes backpressure instead of spawning unbounded goroutines.",
      "Chart freeze promotes waitlist once, then closes the shard explicitly.",
    ],
  },
  {
    id: "proof-gaps",
    title: "What is still open",
    status: "planned",
    source: "AGENTS.md §Do this next · docs/09-engineering.md",
    summary:
      "The showcase should be trusted more for being honest about open proof work, not less. The allocator is proven; full hosted production proof is not.",
    points: [
      "A credible distributed 50k proof on the full stack is still open.",
      "A bookings-with-Postgres-and-Redis-stopped drill remains an explicit production gate.",
      "Hosted bot win-rate and Jain-index evidence must come from measured runs, not this screen.",
    ],
  },
];

export const engineeringEnvironment: EngineeringEnvironmentRow[] = [
  { component: "Trains", state: "50 production-like trains", note: "4,378 Tatkal berths across 3,175 stations and 17 zones" },
  { component: "Users", state: "50,006 synthetic accounts", note: "Includes passengers, consent records, booking history and KYC distributions" },
  { component: "Booking store", state: "LocalStack DynamoDB", note: "Real booking path, with Streams and S3 snapshots in the stack" },
  { component: "Account plane", state: "Postgres + Redis", note: "Used for users, OTP, revocation and wallet, but isolated from booking commit" },
  { component: "Policy", state: "order=randomised", note: "Admission waves enabled so fairness is enforceable, not decorative" },
];

export const engineeringDocMap = [
  {
    title: "Research dossier",
    path: "docs/01-research-dossier.md",
    summary: "The source material for IRCTC failures, comparable systems, and the policy case for changing the rule.",
  },
  {
    title: "How it works",
    path: "docs/02-how-it-works.md",
    summary: "The short domain explanation of route legs, berths, and why the same berth can be sold on non-overlapping segments.",
  },
  {
    title: "High-level design",
    path: "docs/03-hld.md",
    summary: "The implementation shape: admission, fairness, allocator, storage, wallet, waitlist, and deployment boundaries.",
  },
  {
    title: "International comparison",
    path: "docs/04-international-comparison.md",
    summary: "Which rationing ideas we borrowed, and which ones we explicitly rejected.",
  },
  {
    title: "India compliance",
    path: "docs/05-india-compliance.md",
    summary: "DPDP, Aadhaar, consent, and why the repo uses synthetic people and hashed identifiers only.",
  },
  {
    title: "Japan and Switzerland",
    path: "docs/06-japan-switzerland.md",
    summary: "Operational lessons from systems that avoid the IRCTC-style scramble in different ways.",
  },
  {
    title: "Storage architecture",
    path: "docs/07-storage-architecture.md",
    summary: "Why DynamoDB is the write truth while Postgres and Redis stay in the account plane.",
  },
  {
    title: "Bot defence",
    path: "docs/08-bot-defence.md",
    summary: "Randomized order, proof binding, beacon timing, and the argument for removing the bot value proposition.",
  },
  {
    title: "Engineering report",
    path: "docs/09-engineering.md",
    summary: "Measured numbers, failure handling, environment notes, and the remaining production proof work.",
  },
];
