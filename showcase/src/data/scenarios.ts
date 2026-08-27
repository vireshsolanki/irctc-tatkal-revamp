import type { DemoScenario, ScenarioDefinition, WalletSnapshot } from "@/types/showcase";

const wallet: WalletSnapshot = { available: 3200, held: 0, captured: 0 };
const bookedWallet: WalletSnapshot = { available: 1390, held: 0, captured: 1810 };

const metrics = (overrides: Partial<ScenarioDefinition["result"]["metricDelta"]> = {}) => ({
  allocations: 0,
  captures: 0,
  releases: 0,
  pnrCount: 0,
  oversells: 0,
  verificationRejects: 0,
  retries: 0,
  ...overrides,
});

const stages = (...items: Array<[string, string, string, string]>) =>
  items.map(([id, label, detail, at]) => ({ id, label, detail, at }));

export const scenarioDefinitions: Record<DemoScenario, ScenarioDefinition> = {
  "happy-path": {
    id: "happy-path", label: "Happy path", group: "Booking", summary: "Proof, hold, berth, settlement and PNR complete once.",
    stages: stages(
      ["armed", "Session armed", "Signed booking and spend entitlements are ready.", "T−02.0"],
      ["proof", "Proof verified", "The simulated gateway accepts the window proof.", "T+00.1"],
      ["hold", "Funds held", "₹1,810 moves from available to held.", "T+00.2"],
      ["allocate", "Berth committed", "B2 · 42 wins a non-overlapping leg mask.", "T+00.3"],
      ["settle", "Funds captured", "The bounded worker captures the prepared hold.", "T+02.2"],
      ["pnr", "PNR issued", "One booking, one capture, one PNR.", "T+02.4"],
    ),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "Berth B2 · 42 confirmed", explanation: "The request crossed the inventory boundary once and the prepared wallet hold settled once.", pnr: "TK4214071", berth: "B2 · 42", nextAction: "Ticket ready to share" },
  },
  "sold-out": {
    id: "sold-out", label: "Sold out → alternative", group: "Booking", summary: "No fit is found; funds release and a useful alternative appears.",
    stages: stages(["armed", "Session armed", "The one-tap request is ready.", "T−02.0"], ["proof", "Proof verified", "Entitlement is valid.", "T+00.1"], ["hold", "Funds held", "₹1,810 is reserved briefly.", "T+00.2"], ["scan", "No berth fits", "Every candidate overlaps at least one requested leg.", "T+00.4"], ["release", "Funds released", "The full hold returns to available balance.", "T+00.6"], ["suggest", "Alternative suggested", "16588 · Sleeper · ₹615 is offered.", "T+00.8"]),
    result: { terminalStatus: "released", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ releases: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "This train sold out", explanation: "No inventory was mutated and the temporary hold was fully released.", nextAction: "Try 16588 Mumbai Express · 06:40" },
  },
  waitlist: {
    id: "waitlist", label: "Waitlist", group: "Booking", summary: "A sold-out request joins an explicit, no-charge candidate queue.",
    stages: stages(["armed", "Session armed", "Passenger and route are prepared.", "T−02.0"], ["proof", "Proof verified", "The request is admissible.", "T+00.1"], ["scan", "Quota exhausted", "No berth can be committed.", "T+00.3"], ["waitlist", "Waitlist joined", "Candidate position WL 12 is recorded.", "T+00.5"], ["release", "Funds available", "No capture occurs before fulfilment.", "T+00.6"]),
    result: { terminalStatus: "waitlisted", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics(), invariants: { noOversell: true, fundsSafe: true }, title: "Waitlist position WL 12", explanation: "The passenger has a visible place in the candidate queue and no funds were held or captured.", nextAction: "Auto-fulfilment remains illustrative" },
  },
  "payment-delayed": {
    id: "payment-delayed", label: "Payment delayed", group: "Payments", summary: "Inventory commits while settlement remains honestly queued.",
    stages: stages(["armed", "Session armed", "Spend authorization is ready.", "T−02.0"], ["proof", "Proof verified", "The request enters allocation.", "T+00.1"], ["hold", "Funds held", "₹1,810 is protected for settlement.", "T+00.2"], ["allocate", "Berth committed", "The durable inventory condition succeeds.", "T+00.4"], ["delay", "Gateway delayed", "The PNR exists; settlement stays inside its deadline.", "T+03.0"], ["settle", "Captured after delay", "The queued attempt resolves exactly once.", "T+06.0"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "Confirmed · settlement caught up", explanation: "Third-party delay did not hold the scarce berth-selection loop open.", pnr: "TK4214108", berth: "B2 · 42" },
  },
  "payment-declined": {
    id: "payment-declined", label: "Declined + compensated", group: "Payments", summary: "A failed capture triggers cancellation, berth return and release.",
    stages: stages(["armed", "Session armed", "The authorization is prepared.", "T−02.0"], ["hold", "Funds held", "₹1,810 enters held balance.", "T+00.2"], ["allocate", "Berth committed", "A provisional PNR is recorded.", "T+00.4"], ["decline", "Capture declined", "The simulated gateway rejects settlement.", "T+02.5"], ["compensate", "Booking compensated", "The berth returns through the normal inventory path.", "T+02.7"], ["release", "Funds released", "Available balance is restored in full.", "T+02.9"]),
    result: { terminalStatus: "released", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ allocations: 1, releases: 1 }), invariants: { noOversell: true, fundsSafe: true, inventoryRestored: true }, title: "Payment declined · booking reversed", explanation: "The simulated compensation returns both inventory and the wallet hold; no active PNR remains.", nextAction: "Retry with a fresh authorization" },
  },
  "queue-busy": {
    id: "queue-busy", label: "Queue busy + retry", group: "Resilience", summary: "Backpressure refuses excess work, then a bounded retry succeeds.",
    stages: stages(["armed", "Session armed", "The request is ready.", "T−02.0"], ["busy", "Settlement queue busy", "A retry hint is returned before mutation.", "T+00.1"], ["retry", "Retry admitted", "The deterministic retry uses the same intent.", "T+00.8"], ["hold", "Funds held", "₹1,810 moves to held.", "T+00.9"], ["allocate", "Berth committed", "The conditional commit succeeds.", "T+01.0"], ["settle", "Captured", "Settlement completes once.", "T+03.0"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1, retries: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "Retry succeeded", explanation: "Backpressure was visible and recoverable; the initial attempt changed neither wallet nor inventory.", pnr: "TK4214145", berth: "B2 · 42" },
  },
  "re-arm": {
    id: "re-arm", label: "401 re-arm + retry", group: "Resilience", summary: "An expired pre-authorization is refreshed before mutation.",
    stages: stages(["armed", "Session armed", "An older entitlement is loaded.", "T−02.0"], ["expired", "Authorization expired", "The simulated gateway returns 401 before inventory.", "T+00.1"], ["rearm", "Session re-armed", "A fresh signed entitlement replaces it.", "T+00.6"], ["proof", "Proof verified", "The retry is accepted.", "T+00.8"], ["allocate", "Berth committed", "One durable allocation succeeds.", "T+01.0"], ["settle", "Captured + PNR", "The fresh request completes once.", "T+03.0"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1, retries: 1, verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "Re-armed and confirmed", explanation: "The expired attempt was rejected before mutation; only the fresh entitlement booked.", pnr: "TK4214182", berth: "B2 · 42" },
  },
  duplicate: {
    id: "duplicate", label: "Duplicate idempotent submission", group: "Resilience", summary: "Two identical taps resolve to one allocation, capture and PNR.",
    stages: stages(["armed", "Session armed", "One idempotency key is prepared.", "T−02.0"], ["first", "First request admitted", "The claim for the key succeeds.", "T+00.1"], ["duplicate", "Duplicate detected", "The second request reads the original result.", "T+00.2"], ["allocate", "Berth committed once", "Only the first claim reaches inventory.", "T+00.4"], ["settle", "Captured once", "Only one wallet capture is appended.", "T+02.0"], ["pnr", "One PNR returned twice", "Both callers receive TK4214219.", "T+02.2"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1 }), invariants: { noOversell: true, fundsSafe: true, idempotent: true }, title: "Duplicate safely replayed", explanation: "The duplicate returns the original outcome without a second allocation or capture.", pnr: "TK4214219", berth: "B2 · 42" },
  },
  restart: {
    id: "restart", label: "Restart + beacon rotation", group: "Resilience", summary: "A stale proof is rejected and the request recovers with the current beacon.",
    stages: stages(["armed", "Session armed", "The original beacon proof is prepared.", "T−02.0"], ["restart", "Gateway restarted", "Rebuildable memory state is lost; durable state remains.", "T+00.1"], ["rotate", "Beacon rotated", "The stale proof cannot be replayed.", "T+00.3"], ["refresh", "Proof refreshed", "The client derives a current proof.", "T+00.6"], ["allocate", "Durable commit succeeds", "DynamoDB remains the collision authority.", "T+00.8"], ["settle", "Captured + PNR", "The recovered request completes once.", "T+02.8"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1, retries: 1, verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "Recovered after restart", explanation: "Rebuildable cache loss does not replace the durable conditional write as inventory truth.", pnr: "TK4214256", berth: "B2 · 42" },
  },
  "account-outage": {
    id: "account-outage", label: "Account plane outage", group: "Resilience", summary: "Preparation fails before the protected inventory path begins.",
    stages: stages(["prepare", "Preparing account", "Passenger and wallet data are requested off-peak.", "T−15m"], ["outage", "Account plane unavailable", "Postgres/Redis cannot prepare a fresh entitlement.", "T−14m"], ["blocked", "Arming blocked", "The UI keeps the user outside the booking path.", "T−14m"], ["safe", "No mutation", "Inventory and wallet are unchanged.", "T−14m"]),
    result: { terminalStatus: "rejected", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics(), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true }, title: "Could not arm this plan", explanation: "The account-plane outage is surfaced before inventory mutation; an already prepared entitlement would not require this call.", nextAction: "Retry preparation before the window" },
  },
  "forged-token": {
    id: "forged-token", label: "Forged token", group: "Security", summary: "A bad signature is rejected at the gateway boundary.",
    stages: stages(["submit", "Request submitted", "A client presents a modified entitlement.", "T+00.0"], ["signature", "Signature invalid", "Local verification detects the forgery.", "T+00.1"], ["reject", "Request rejected", "No wallet or inventory operation is attempted.", "T+00.1"]),
    result: { terminalStatus: "rejected", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true }, title: "Forged token rejected", explanation: "The request stops at signature verification with wallet and inventory unchanged." },
  },
  "invalid-proof": {
    id: "invalid-proof", label: "Invalid proof", group: "Security", summary: "A malformed window proof cannot enter allocation.",
    stages: stages(["submit", "Request submitted", "The token is valid but its proof is malformed.", "T+00.0"], ["proof", "Proof invalid", "The verifier cannot reproduce the presented digest.", "T+00.1"], ["reject", "Request rejected", "The hot path exits before wallet or inventory.", "T+00.1"]),
    result: { terminalStatus: "rejected", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true }, title: "Invalid proof rejected", explanation: "The proof gate prevents malformed requests from consuming scarce allocation work." },
  },
  "proof-replay": {
    id: "proof-replay", label: "Proof replay", group: "Security", summary: "A previously accepted proof is spent and cannot mutate state twice.",
    stages: stages(["submit", "Proof presented again", "A prior request is replayed after acceptance.", "T+00.0"], ["lookup", "Replay has no new claim", "The same key resolves idempotently; a new key meets the spent entitlement guard.", "T+00.1"], ["reject", "Second mutation rejected", "The original outcome remains the only mutation.", "T+00.1"]),
    result: { terminalStatus: "rejected", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true, replayRejected: true }, title: "Second mutation rejected", explanation: "Current safeguards rely on idempotency and in-process entitlement consumption; proof IDs themselves are not durably consumed." },
  },
  "spent-entitlement": {
    id: "spent-entitlement", label: "Spent entitlement", group: "Security", summary: "A one-use spending authorization fails closed after capture.",
    stages: stages(["submit", "Entitlement presented", "The authorization was consumed by a prior booking.", "T+00.0"], ["spent", "Entitlement already spent", "The ledger marks the authorization as unavailable.", "T+00.1"], ["reject", "Request rejected", "No second hold or inventory write occurs.", "T+00.1"]),
    result: { terminalStatus: "rejected", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true }, title: "Spent entitlement rejected", explanation: "The one-use authorization cannot be converted into a second booking." },
  },
  "bot-fairness": {
    id: "bot-fairness", label: "FCFS vs randomized fairness", group: "Fairness", summary: "Equal valid clients are compared under speed and randomized policies.",
    stages: stages(["cohort", "Cohort fixed", "100 human and automated clients hold valid entitlements.", "T−15m"], ["fcfs", "FCFS run", "Faster automated arrivals take 79% of illustrative wins.", "T+00.5"], ["reset", "Inventory reset", "The same deterministic cohort starts again.", "T+01.0"], ["random", "Randomized admission", "Positions, not arrival speed, define admission waves.", "T+01.5"], ["compare", "Fairness compared", "Illustrative Jain index rises from 0.31 to 0.96.", "T+02.0"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics(), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true }, title: "Speed advantage neutralized", explanation: "Randomized admission equalizes valid clients in this simulation; it does not identify whether a client is human." },
  },
};

export const scenarioList = Object.values(scenarioDefinitions);

export const isDemoScenario = (value: string | null): value is DemoScenario =>
  value !== null && Object.prototype.hasOwnProperty.call(scenarioDefinitions, value);
