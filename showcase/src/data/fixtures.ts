export const journeyFixture = {
  illustrative: true,
  train: { number: "22998", name: "SURAT SUPERFAST", board: "Surat Superfast · 22998" },
  from: { code: "YPR", name: "Yesvantpur Jn", time: "21:15" },
  to: { code: "ST", name: "Surat", time: "19:45 +1" },
  date: "29 Aug 2026",
  travelClass: "AC 3-Tier",
  quota: "Tatkal",
  passenger: "Anita Rao · 34",
  fare: 1810,
  wallet: 3200,
  entitlement: "Pre-authorized session · valid",
  alternative: { train: "16588 Mumbai Express", time: "06:40", class: "Sleeper", fare: 615 },
} as const;

export const architectureNodes = [
  { illustrative: true, phase: "Before T−2", title: "Account preparation", detail: "Product design prepares passenger, consent and RailwayCoins authority off-peak; the current handler still authorizes around booking.", status: "simulated" },
  { illustrative: true, phase: "T−2", title: "Arm + admission", detail: "Signed booking and spend entitlements enter a bounded admission lane.", status: "simulated" },
  { illustrative: true, phase: "T−0", title: "Gateway verification", detail: "Signature, entitlement and proof checks run without account-plane calls.", status: "implemented" },
  { illustrative: true, phase: "+1 ms", title: "Memory filter", detail: "A route-leg bitmap rejects impossible berth candidates in-process.", status: "implemented" },
  { illustrative: true, phase: "+6 ms", title: "DynamoDB commit", detail: "A conditional write is the authoritative distributed collision gate.", status: "implemented" },
  { illustrative: true, phase: "+10 ms", title: "Settlement queue", detail: "Bounded workers capture or release the prepared RailwayCoins hold.", status: "implemented" },
  { illustrative: true, phase: "+3 s", title: "Ledger + PNR", detail: "Settlement and compensation append evidence; the booking exposes a PNR.", status: "implemented" },
  { illustrative: true, phase: "Ongoing", title: "Operations", detail: "Invariant, reconciliation and queue-pressure signals make failure visible.", status: "simulated" },
] as const;

export const heatmapFixture = {
  illustrative: true,
  legs: ["SBC–YPR", "YPR–TK", "TK–TTR", "TTR–ST", "ST–BRC", "BRC–ADI", "ADI–GIMB"],
  rows: [
    { berth: "S1 · 01", occupancy: "1111111" },
    { berth: "S1 · 02", occupancy: "1110000" },
    { berth: "S1 · 03", occupancy: "0001111" },
    { berth: "S1 · 04", occupancy: "1101011" },
    { berth: "S1 · 05", occupancy: "0000000" },
    { berth: "S2 · 18", occupancy: "1010101" },
    { berth: "S2 · 19", occupancy: "0011001" },
    { berth: "S2 · 20", occupancy: "0100000" },
  ],
} as const;

export const shardFixture = [
  { illustrative: true, key: "20686 · SL", occupied: 96, berths: 144, strategy: "best-fit", sequence: 4821 },
  { illustrative: true, key: "22998 · 3A", occupied: 58, berths: 72, strategy: "best-fit", sequence: 2210 },
  { illustrative: true, key: "16588 · SL", occupied: 112, berths: 144, strategy: "arrival", sequence: 3312 },
] as const;

export const metricsFixture = {
  illustrative: true,
  requests: 48200,
  requestsPerSecond: 98,
  allocations: 214,
  ticketsSold: 188,
  oversells: 0,
  verificationRejects: 18742,
  compensations: 9,
  jainIndex: 0.94,
  baselineJainIndex: 0.31,
  reconciliationOk: true,
  invariantOk: true,
} as const;

export const ledgerFixture = [
  { illustrative: true, id: "LG-0210", pnr: "TK4214034", type: "release", amount: 615, at: "09:40:18" },
  { illustrative: true, id: "LG-0211", pnr: "TK4214071", type: "allocation", amount: 1810, at: "09:40:24" },
  { illustrative: true, id: "LG-0212", pnr: "TK4214108", type: "capture", amount: 680, at: "09:40:30" },
  { illustrative: true, id: "LG-0213", pnr: "TK4214145", type: "allocation", amount: 2565, at: "09:40:36" },
  { illustrative: true, id: "LG-0214", pnr: "TK4214182", type: "capture", amount: 615, at: "09:40:42" },
] as const;

export const fairnessFixture = {
  illustrative: true,
  fcfs: { humans: 21, automated: 79, jain: 0.31 },
  randomised: { humans: 51, automated: 49, jain: 0.96 },
  note: "Valid automated clients receive the same randomized admission treatment; speed alone does not select the winner.",
} as const;
