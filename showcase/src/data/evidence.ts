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
    status: "planned",
    sourceDocument: "docs/08-bot-defence.md §3.3 · AGENTS.md §5",
    claim: "A window-open beacon would invalidate pre-staged payloads.",
    proves: "The explorer specifies the rejection contract and recovery path.",
    doesNotProve: "The plan is not evidence of a deployed or integrated control.",
  },
  {
    id: "load",
    title: "End-to-end load work",
    status: "planned",
    sourceDocument: "PLAN.md §13 · AGENTS.md M5",
    claim: "JMeter T1–T8 and degradation runs are required proof work.",
    proves: "The acceptance gates and measurements are explicitly defined.",
    doesNotProve: "The illustrative dashboard values are not load-test results.",
  },
];

export const getEvidence = (id: string) => evidenceCatalogue.find((item) => item.id === id)!;
