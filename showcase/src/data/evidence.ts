import type { EvidenceItem } from "@/types/showcase";

export const evidenceCatalogue: EvidenceItem[] = [
  {
    id: "allocator",
    title: "Route-leg allocation core",
    status: "implemented",
    sourceDocument: "AGENTS.md · internal/alloc",
    claim: "Bitmask allocation and durable conditional commits are present in the repository.",
    proves: "The code and unit tests encode non-overlapping journey-leg allocation.",
    doesNotProve: "This static page is not executing that code or measuring hosted throughput.",
  },
  {
    id: "wallet",
    title: "Prepared wallet authorization",
    status: "implemented",
    sourceDocument: "docs/03-hld.md §9 · internal/payment",
    claim: "The current gateway creates a RailwayCoins hold and signed spend authorization around booking; settlement later captures or releases it.",
    proves: "Wallet authorization, signed spend tokens, capture and release code exist in the repository.",
    doesNotProve: "Pre-window preparation is design intent, not current handler behavior; no real money moves here.",
  },
  {
    id: "demo",
    title: "Interactive booking walkthrough",
    status: "simulated",
    sourceDocument: "showcase/src/data/scenarios.ts",
    claim: "Deterministic branches demonstrate expected state and compensation behavior.",
    proves: "The intended UX and invariants are understandable and repeatable.",
    doesNotProve: "It is not a backend response, integration run or production trace.",
  },
  {
    id: "random-admission",
    title: "Randomized admission on booking path",
    status: "implemented",
    sourceDocument: "internal/gateway/book.go · internal/booking/registry.go",
    claim: "Admission proof verification, randomized admission, and origin budgets are wired into the current booking flow.",
    proves: "The current code enforces admission and fairness gates before allocation.",
    doesNotProve: "It does not prove hosted bot win rates, Jain-index outcomes, or end-to-end capacity under load.",
  },
  {
    id: "beacon",
    title: "Window beacon proof",
    status: "implemented",
    sourceDocument: "internal/booking/admission.go · docs/08-bot-defence.md §3.3",
    claim: "The booking path requires SHA256(beacon || token || idempotency key), with the beacon generated only at window open.",
    proves: "Invalid proof attempts are rejected before inventory or wallet mutation, and the real-stack E2E suite exercises that contract.",
    doesNotProve: "It does not prove hosted resistance against every bot stack or replace the randomized admission policy.",
  },
  {
    id: "load",
    title: "Real-stack functional and load evidence",
    status: "implemented",
    sourceDocument: "reports/jmeter/func-20260828-scale1k-report/statistics.json · reports/jmeter/func-20260828-scale5k-sustained-report/statistics.json · reports/jmeter/func-20260828-scale10k-report/statistics.json · e2e/README.md · docs/09-engineering.md",
    claim: "The repository now carries measured JMeter artefacts from the live local stack and a Playwright suite that passed end to end on Friday, August 28, 2026.",
    proves: "Smoke stampede, nearby and mixed JMeter scenarios, a clean 1k stampede run, and the local 5k and 10k boundary runs all hit the running frontend/backend/LocalStack/Postgres/Redis stack with raw JTL evidence.",
    doesNotProve: "A distributed 50k JMeter proof and the account-plane-down degradation run at real AWS scale — see the next item, since that gap has since been closed.",
  },
  {
    id: "aws-proof",
    title: "50,000-concurrency proof on real AWS",
    status: "verified",
    sourceDocument: "docs/10-production-readiness.md · reports/aws-50k-final-proof-2026-09-06.md · reports/aws-loadtest-findings-2026-09-06.md",
    claim: "The full Terraform-provisioned AWS stack was driven to 50,000 concurrent connections with AWS's own Distributed Load Testing solution, then chaos-tested by revoking real network access to RDS and Redis mid-run.",
    proves: "Zero 429/5xx/timeouts across 180,000 real requests; 9,000/9,000 tickets matched exactly across DynamoDB, RDS, and a live idempotency-record scan; zero seat collisions checked at the physical-berth level; all three database-outage combinations completed with every ticket accounted for.",
    doesNotProve: "50,000 is concurrent connections, not 50,000 distinct real identities (capped at 9,000 by a WAF rate limit on the test tooling, not the app) — see the AWS proof tab for why that distinction doesn't weaken the result. A small, bounded latency tail under an RDS outage was found and documented, not eliminated.",
  },
];

export const getEvidence = (id: string) => evidenceCatalogue.find((item) => item.id === id)!;
