export type ShowcaseTab = "demo" | "app" | "thinking" | "system" | "engineering" | "proof" | "video";

export type SystemSection =
  | "architecture"
  | "planner"
  | "payments"
  | "security"
  | "inventory"
  | "ops"
  | "research";

// "verified" sits above "implemented": implemented means the code exists,
// verified means it was run for real against provisioned AWS infrastructure
// and measured, not inferred. See src/data/proof.ts and docs/10-production-readiness.md.
export type EvidenceStatus = "implemented" | "verified" | "simulated" | "planned";

export type DemoScenario =
  | "happy-path"
  | "sold-out"
  | "waitlist"
  | "payment-delayed"
  | "payment-declined"
  | "queue-busy"
  | "re-arm"
  | "duplicate"
  | "restart"
  | "account-outage"
  | "forged-token"
  | "invalid-proof"
  | "proof-replay"
  | "spent-entitlement"
  | "bot-fairness";

export type DemoStageState = "pending" | "active" | "done" | "failed";

export interface DemoStage {
  id: string;
  label: string;
  detail: string;
  state: DemoStageState;
  at: string;
}

export interface WalletSnapshot {
  available: number;
  held: number;
  captured: number;
}

export interface MetricDelta {
  allocations: number;
  captures: number;
  releases: number;
  pnrCount: number;
  oversells: number;
  verificationRejects: number;
  retries: number;
}

export interface DemoScenarioResult {
  terminalStatus: "confirmed" | "released" | "waitlisted" | "rejected";
  walletTransition: { from: WalletSnapshot; to: WalletSnapshot };
  metricDelta: MetricDelta;
  invariants: {
    noOversell: boolean;
    fundsSafe: boolean;
    inventoryUnchanged?: boolean;
    inventoryRestored?: boolean;
    idempotent?: boolean;
    replayRejected?: boolean;
  };
  title: string;
  explanation: string;
  pnr?: string;
  berth?: string;
  nextAction?: string;
}

export interface ScenarioDefinition {
  id: DemoScenario;
  label: string;
  group: "Booking" | "Payments" | "Resilience" | "Security" | "Fairness";
  summary: string;
  stages: Omit<DemoStage, "state">[];
  result: DemoScenarioResult;
}

export interface EvidenceItem {
  id: string;
  title: string;
  status: EvidenceStatus;
  sourceDocument: string;
  claim: string;
  proves: string;
  doesNotProve: string;
}

export interface VideoConfig {
  url?: string;
  posterUrl?: string;
  repositoryUrl?: string;
}

export interface DemoState {
  scenario: DemoScenario;
  stages: DemoStage[];
  stageIndex: number;
  playing: boolean;
  elapsedSeconds: number;
  result: DemoScenarioResult | null;
}

export type DemoAction =
  | { type: "select"; scenario: DemoScenario }
  | { type: "play" }
  | { type: "pause" }
  | { type: "step" }
  | { type: "reset" };
