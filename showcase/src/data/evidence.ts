import type { EvidenceItem } from "@/types/showcase";

export const evidenceCatalogue: EvidenceItem[] = [
  {
    id: "allocator",
    title: "Seat allocation core",
    status: "implemented",
    sourceDocument: "internal/alloc · docs/09-engineering.md",
    claim: "Per-segment seat occupancy records and database writes that only succeed if the seat is free are both in the repository.",
    proves: "The code and its unit tests enforce non-overlapping seat allocation across journey segments.",
    doesNotProve: "This static page does not execute that code or measure hosted throughput.",
  },
  {
    id: "wallet",
    title: "Wallet pre-authorization",
    status: "implemented",
    sourceDocument: "docs/03-hld.md §9 · internal/payment",
    claim: "The current gateway creates a RailwayCoins hold and a signed booking authorization for each booking; settlement then captures or releases it.",
    proves: "Wallet authorization, signed booking authorizations, and the capture-and-release code all exist in the repository.",
    doesNotProve: "Pre-window preparation is the intended design, not current handler behavior, and no real money moves in this showcase.",
  },
  {
    id: "demo",
    title: "Interactive booking walkthrough",
    status: "simulated",
    sourceDocument: "showcase/src/data/scenarios.ts",
    claim: "Deterministic scenario branches demonstrate the expected state changes and compensation behavior.",
    proves: "The intended user experience and its correctness rules are understandable and repeatable.",
    doesNotProve: "It is not a real backend response, an integration run, or a production trace.",
  },
  {
    id: "random-admission",
    title: "Randomized admission on the booking path",
    status: "implemented",
    sourceDocument: "internal/gateway/book.go · internal/booking/registry.go",
    claim: "Admission proof verification, randomized admission, and origin-level seat budgets are wired into the current booking flow.",
    proves: "The current code enforces admission and fairness checks before seat allocation.",
    doesNotProve: "It does not prove hosted bot win rates or end-to-end capacity under load.",
  },
  {
    id: "beacon",
    title: "Window proof of presence",
    status: "implemented",
    sourceDocument: "internal/booking/admission.go · docs/08-bot-defence.md §3.3",
    claim: "The booking path requires a proof of presence, computed as SHA256(beacon || token || idempotency key) (a duplicate-safe request ID), generated only after the window opens.",
    proves: "Invalid proof attempts are rejected before any inventory or wallet change, and the end-to-end suite exercises that contract.",
    doesNotProve: "It does not prove resistance against every hosted bot stack, or replace the randomized admission policy.",
  },
  {
    id: "load",
    title: "Real-stack functional and load evidence",
    status: "implemented",
    sourceDocument: "reports/jmeter/func-20260828-scale1k-report/statistics.json · reports/jmeter/func-20260828-scale5k-sustained-report/statistics.json · reports/jmeter/func-20260828-scale10k-report/statistics.json · e2e/README.md · docs/09-engineering.md",
    claim: "The repository carries measured JMeter load-test reports from the live stack, and a Playwright end-to-end suite that passed in full on Friday, August 28, 2026.",
    proves: "Smoke, stampede, nearby, and mixed JMeter scenarios — including the clean 1,000-request run and the 5,000- and 10,000-request boundary runs — hit the full frontend, backend, LocalStack, Postgres, and Redis stack, with raw JTL evidence to back it up.",
    doesNotProve: "A distributed 50,000-request JMeter proof and a degradation run with account services (Postgres, Redis) down remain open work.",
  },
];

export const getEvidence = (id: string) => evidenceCatalogue.find((item) => item.id === id)!;
