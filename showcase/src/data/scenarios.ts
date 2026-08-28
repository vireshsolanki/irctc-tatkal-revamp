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
    id: "happy-path", label: "Happy path", group: "Booking", summary: "Presence is verified once, payment is held, a seat is assigned, and one ticket is issued.",
    stages: stages(
      ["armed", "Session armed", "The signed booking authorization is ready.", "T−02.0"],
      ["proof", "Proof verified", "The simulated gateway accepts the proof of presence.", "T+00.1"],
      ["hold", "Funds held", "₹1,810 moves from available to held.", "T+00.2"],
      ["allocate", "Berth committed", "B2 · 42 has no conflict across any segment of the journey.", "T+00.3"],
      ["settle", "Funds captured", "The fixed-size settlement queue captures the prepared hold.", "T+02.2"],
      ["pnr", "PNR issued", "One booking, one capture, one PNR.", "T+02.4"],
    ),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "Berth B2 · 42 confirmed", explanation: "The seat was assigned exactly once, and the prepared payment hold settled exactly once.", pnr: "TK4214071", berth: "B2 · 42", nextAction: "Ticket ready to share" },
  },
  "sold-out": {
    id: "sold-out", label: "Sold out → alternative", group: "Booking", summary: "No seat fits every segment of the journey. The held payment is released in full, and a realistic alternative is offered.",
    stages: stages(["armed", "Session armed", "The one-tap request is ready.", "T−02.0"], ["proof", "Proof verified", "The signed booking authorization is valid.", "T+00.1"], ["hold", "Funds held", "₹1,810 is reserved briefly.", "T+00.2"], ["scan", "No berth fits", "Every candidate seat conflicts with at least one segment of the journey.", "T+00.4"], ["release", "Funds released", "The full hold returns to available balance.", "T+00.6"], ["suggest", "Alternative suggested", "16588 · Sleeper · ₹615 is offered.", "T+00.8"]),
    result: { terminalStatus: "released", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ releases: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "This train sold out", explanation: "No seat was assigned, and the temporary payment hold was fully released.", nextAction: "Try 16588 Mumbai Express · 06:40" },
  },
  waitlist: {
    id: "waitlist", label: "Waitlist", group: "Booking", summary: "When no seat is available, the traveller gets a visible place in the queue at no charge.",
    stages: stages(["armed", "Session armed", "Passenger and route are prepared.", "T−02.0"], ["proof", "Proof verified", "The request qualifies to proceed.", "T+00.1"], ["scan", "Quota exhausted", "No seat can be assigned.", "T+00.3"], ["waitlist", "Waitlist joined", "Candidate position WL 12 is recorded.", "T+00.5"], ["release", "Funds available", "No payment is captured before a seat becomes available.", "T+00.6"]),
    result: { terminalStatus: "waitlisted", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics(), invariants: { noOversell: true, fundsSafe: true }, title: "Waitlist position WL 12", explanation: "The traveller has a visible place in the queue, and no payment was held or captured.", nextAction: "Waitlist promotion shown here is illustrative, not automated" },
  },
  "payment-delayed": {
    id: "payment-delayed", label: "Payment delayed", group: "Payments", summary: "The seat is secured immediately; payment settlement is shown honestly as still in progress.",
    stages: stages(["armed", "Session armed", "The signed booking authorization is ready.", "T−02.0"], ["proof", "Proof verified", "The request moves on to seat assignment.", "T+00.1"], ["hold", "Funds held", "₹1,810 is protected for settlement.", "T+00.2"], ["allocate", "Berth committed", "The seat is assigned with a database write that only succeeds if it is still free.", "T+00.4"], ["delay", "Gateway delayed", "The ticket already exists; payment settlement stays within its deadline.", "T+03.0"], ["settle", "Captured after delay", "The queued payment attempt completes exactly once.", "T+06.0"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "Confirmed · settlement caught up", explanation: "A slow payment gateway did not delay the seat decision itself.", pnr: "TK4214108", berth: "B2 · 42" },
  },
  "payment-declined": {
    id: "payment-declined", label: "Declined + reversed", group: "Payments", summary: "When payment fails, the booking is automatically reversed: the seat returns to inventory and the hold is released.",
    stages: stages(["armed", "Session armed", "The authorization is prepared.", "T−02.0"], ["hold", "Funds held", "₹1,810 enters held balance.", "T+00.2"], ["allocate", "Berth committed", "A provisional PNR is recorded.", "T+00.4"], ["decline", "Capture declined", "The simulated gateway rejects the payment.", "T+02.5"], ["compensate", "Booking reversed", "The seat automatically returns to inventory through the normal booking path.", "T+02.7"], ["release", "Funds released", "Available balance is restored in full.", "T+02.9"]),
    result: { terminalStatus: "released", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ allocations: 1, releases: 1 }), invariants: { noOversell: true, fundsSafe: true, inventoryRestored: true }, title: "Payment declined · booking reversed", explanation: "This automatically reverses the booking: the seat returns to inventory and the payment hold is released. No active PNR remains.", nextAction: "Retry with a fresh signed booking authorization" },
  },
  "queue-busy": {
    id: "queue-busy", label: "Queue busy + retry", group: "Resilience", summary: "The system declines extra work with a clear retry signal instead of silently queueing it, then a bounded retry succeeds.",
    stages: stages(["armed", "Session armed", "The request is ready.", "T−02.0"], ["busy", "Settlement queue busy", "A retry signal is returned before anything changes.", "T+00.1"], ["retry", "Retry admitted", "The retry reuses the same request intent.", "T+00.8"], ["hold", "Funds held", "₹1,810 moves to held.", "T+00.9"], ["allocate", "Berth committed", "The seat is assigned with a write that only succeeds if it is still free.", "T+01.0"], ["settle", "Captured", "Settlement completes once.", "T+03.0"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1, retries: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "Retry succeeded", explanation: "The system declined the first attempt with a clear retry signal instead of queueing it silently; nothing changed until the retry succeeded.", pnr: "TK4214145", berth: "B2 · 42" },
  },
  "re-arm": {
    id: "re-arm", label: "Expired session + retry", group: "Resilience", summary: "An expired booking authorization is refreshed before anything changes.",
    stages: stages(["armed", "Session armed", "An older signed booking authorization is loaded.", "T−02.0"], ["expired", "Authorization expired", "The simulated gateway rejects it (401 Unauthorized) before inventory is touched.", "T+00.1"], ["rearm", "Session re-armed", "A fresh signed booking authorization replaces it — the session is prepared and verified again.", "T+00.6"], ["proof", "Proof verified", "The retry is accepted.", "T+00.8"], ["allocate", "Berth committed", "One seat assignment succeeds, durably recorded.", "T+01.0"], ["settle", "Captured + PNR", "The fresh request completes once.", "T+03.0"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1, retries: 1, verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "Session refreshed and confirmed", explanation: "The expired attempt was rejected before anything changed; only the fresh signed booking authorization completed the booking.", pnr: "TK4214182", berth: "B2 · 42" },
  },
  duplicate: {
    id: "duplicate", label: "Duplicate submission handled once", group: "Resilience", summary: "Two identical taps produce one seat assignment, one payment, and one PNR.",
    stages: stages(["armed", "Session armed", "One duplicate-safe request ID is prepared.", "T−02.0"], ["first", "First request admitted", "The claim tied to that ID succeeds.", "T+00.1"], ["duplicate", "Duplicate detected", "The duplicate is recognized and returns the original result.", "T+00.2"], ["allocate", "Berth committed once", "Only the first claim reaches inventory.", "T+00.4"], ["settle", "Captured once", "Only one payment capture is recorded.", "T+02.0"], ["pnr", "One PNR returned twice", "Both callers receive TK4214219.", "T+02.2"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1 }), invariants: { noOversell: true, fundsSafe: true, idempotent: true }, title: "Duplicate request handled safely", explanation: "The duplicate is recognized and returns the original outcome — no second seat is assigned and no second payment is captured.", pnr: "TK4214219", berth: "B2 · 42" },
  },
  restart: {
    id: "restart", label: "Restart + proof refresh", group: "Resilience", summary: "An outdated proof of presence is rejected, and the request recovers using a fresh one.",
    stages: stages(["armed", "Session armed", "The original proof of presence is prepared.", "T−02.0"], ["restart", "Gateway restarted", "Temporary memory is lost, but durable records remain.", "T+00.1"], ["rotate", "Beacon rotated", "The stale proof cannot be replayed.", "T+00.3"], ["refresh", "Proof refreshed", "The client derives a current proof.", "T+00.6"], ["allocate", "Durable commit succeeds", "DynamoDB remains the single source of truth for seat conflicts.", "T+00.8"], ["settle", "Captured + PNR", "The recovered request completes once.", "T+02.8"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: bookedWallet }, metricDelta: metrics({ allocations: 1, captures: 1, pnrCount: 1, retries: 1, verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true }, title: "Recovered after restart", explanation: "Losing the rebuildable cache does not affect correctness — the durable database write that only succeeds if a seat is still free remains the source of truth.", pnr: "TK4214256", berth: "B2 · 42" },
  },
  "account-outage": {
    id: "account-outage", label: "Account services outage", group: "Resilience", summary: "Preparation fails safely, before the protected booking path even begins.",
    stages: stages(["prepare", "Preparing account", "Passenger and wallet data are requested off-peak.", "T−15m"], ["outage", "Account services unavailable", "Postgres and Redis cannot prepare a fresh signed booking authorization.", "T−14m"], ["blocked", "Arming blocked", "The interface keeps the traveller outside the booking path until preparation succeeds.", "T−14m"], ["safe", "No changes made", "Inventory and wallet are unchanged.", "T−14m"]),
    result: { terminalStatus: "rejected", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics(), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true }, title: "Could not arm this plan", explanation: "The account-services outage is shown before anything changes; a traveller who already prepared a signed booking authorization would not need this step.", nextAction: "Retry preparation before the window" },
  },
  "forged-token": {
    id: "forged-token", label: "Forged token", group: "Security", summary: "A tampered signature is rejected before it can do anything.",
    stages: stages(["submit", "Request submitted", "A client presents a modified signed booking authorization.", "T+00.0"], ["signature", "Signature invalid", "Local verification detects the forgery.", "T+00.1"], ["reject", "Request rejected", "No payment or seat change is attempted.", "T+00.1"]),
    result: { terminalStatus: "rejected", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true }, title: "Forged token rejected", explanation: "The request is stopped at signature verification. Payment and seat inventory remain unchanged." },
  },
  "invalid-proof": {
    id: "invalid-proof", label: "Invalid proof", group: "Security", summary: "A malformed proof of presence is rejected before seat assignment.",
    stages: stages(["submit", "Request submitted", "The authorization is valid, but its proof of presence is malformed.", "T+00.0"], ["proof", "Proof invalid", "The verifier cannot recompute the value that was presented.", "T+00.1"], ["reject", "Request rejected", "The time-critical booking path exits before touching payment or seat inventory.", "T+00.1"]),
    result: { terminalStatus: "rejected", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true }, title: "Invalid proof rejected", explanation: "This check keeps malformed requests from consuming scarce seat-assignment capacity." },
  },
  "proof-replay": {
    id: "proof-replay", label: "Proof replay", group: "Security", summary: "A proof that was already accepted cannot be used to change anything a second time.",
    stages: stages(["submit", "Proof presented again", "A previous request is submitted again after being accepted.", "T+00.0"], ["lookup", "Replay has no new claim", "The same duplicate-safe request ID returns the original result; a new ID instead meets the check for an already-spent authorization.", "T+00.1"], ["reject", "Second change rejected", "The original outcome remains the only change made.", "T+00.1"]),
    result: { terminalStatus: "rejected", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true, replayRejected: true }, title: "Second change rejected", explanation: "Current safeguards rely on the duplicate-safe request ID and on marking the signed booking authorization as spent while the request is in flight — not on durably recording every proof ID that has been used." },
  },
  "spent-entitlement": {
    id: "spent-entitlement", label: "Spent authorization", group: "Security", summary: "A one-use signed booking authorization is rejected once it has already been spent.",
    stages: stages(["submit", "Authorization presented", "The authorization was consumed by a prior booking.", "T+00.0"], ["spent", "Authorization already spent", "The ledger marks the authorization as unavailable.", "T+00.1"], ["reject", "Request rejected", "No second payment hold or seat change occurs.", "T+00.1"]),
    result: { terminalStatus: "rejected", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics({ verificationRejects: 1 }), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true }, title: "Spent authorization rejected", explanation: "The one-use authorization cannot be converted into a second booking." },
  },
  "bot-fairness": {
    id: "bot-fairness", label: "First-come vs randomized fairness", group: "Fairness", summary: "Equally valid clients are compared under a speed-based policy and a randomized one.",
    stages: stages(["cohort", "Cohort fixed", "100 human and automated clients each hold a valid signed booking authorization.", "T−15m"], ["fcfs", "First-come-first-served run", "Faster automated arrivals take 79% of illustrative wins.", "T+00.5"], ["reset", "Inventory reset", "The same deterministic cohort starts again.", "T+01.0"], ["random", "Randomized admission", "Assigned positions, not arrival speed, define the admission order.", "T+01.5"], ["compare", "Fairness compared", "Illustrative Jain fairness index (a standard 0-to-1 score; 1.0 means perfectly even) rises from 0.31 to 0.96.", "T+02.0"]),
    result: { terminalStatus: "confirmed", walletTransition: { from: wallet, to: wallet }, metricDelta: metrics(), invariants: { noOversell: true, fundsSafe: true, inventoryUnchanged: true }, title: "Speed advantage neutralized", explanation: "Randomized admission equalizes valid clients in this simulation; it does not identify whether a client is human." },
  },
};

export const scenarioList = Object.values(scenarioDefinitions);

export const isDemoScenario = (value: string | null): value is DemoScenario =>
  value !== null && Object.prototype.hasOwnProperty.call(scenarioDefinitions, value);
