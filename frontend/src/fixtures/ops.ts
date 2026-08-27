import type { FragmentationResponse, FragmentationRow, OpsDashboard, OpsLedgerEntry, OpsModeMetrics, OpsShard } from "@/lib/contract";

const generatedAt = Date.parse("2026-08-28T09:41:00+05:30");

const legacy: OpsModeMetrics = { requests: 26500, reqPerSecond: 46.2, allocations: 96, rejects: 26404, oversells: 0, ticketsSold: 84, paymentFailures: 5, compensations: 5, verificationRejects: 0 };
const revamp: OpsModeMetrics = { requests: 21700, reqPerSecond: 51.8, allocations: 118, rejects: 21499, oversells: 0, ticketsSold: 104, paymentFailures: 4, compensations: 4, verificationRejects: 18742 };
const overall: OpsModeMetrics = { requests: 48200, reqPerSecond: 98.0, allocations: 214, rejects: 47903, oversells: 0, ticketsSold: 188, paymentFailures: 9, compensations: 9, verificationRejects: 18742 };

// The full backing ledger — one entry per allocation, cycling through the settlement lifecycle.
// Generated deterministically so the fixture never drifts between reads.
const ledgerEntries: OpsLedgerEntry[] = Array.from({ length: overall.allocations }, (_, index) => {
  const type = index % 5 === 0 ? "compensation" : index % 3 === 0 ? "settlement" : "allocation";
  return {
    id: `LG-${(index + 1).toString().padStart(4, "0")}`,
    pnr: `TK${(4213700 + index * 37).toString()}`,
    type,
    amountRupees: 615 + (index % 12) * 45,
    at: generatedAt - (overall.allocations - index) * 5000,
  };
});

// A small, hand-curated ledger tail — this is what the dashboard actually renders (last ~8 of it).
const reconciliationEntries: OpsLedgerEntry[] = [
  { id: "LG-0201", pnr: "TK4213701", type: "allocation", amountRupees: 680, at: generatedAt - 96000 },
  { id: "LG-0202", pnr: "TK4213738", type: "allocation", amountRupees: 1810, at: generatedAt - 90000 },
  { id: "LG-0203", pnr: "TK4213775", type: "settlement", amountRupees: 680, at: generatedAt - 84000 },
  { id: "LG-0204", pnr: "TK4213812", type: "allocation", amountRupees: 615, at: generatedAt - 78000 },
  { id: "LG-0205", pnr: "TK4213849", type: "compensation", amountRupees: 680, at: generatedAt - 72000 },
  { id: "LG-0206", pnr: "TK4213886", type: "allocation", amountRupees: 2565, at: generatedAt - 66000 },
  { id: "LG-0207", pnr: "TK4213923", type: "settlement", amountRupees: 1810, at: generatedAt - 60000 },
  { id: "LG-0208", pnr: "TK4213960", type: "allocation", amountRupees: 615, at: generatedAt - 54000 },
  { id: "LG-0209", pnr: "TK4213997", type: "allocation", amountRupees: 680, at: generatedAt - 48000 },
  { id: "LG-0210", pnr: "TK4214034", type: "compensation", amountRupees: 615, at: generatedAt - 42000 },
  { id: "LG-0211", pnr: "TK4214071", type: "allocation", amountRupees: 1810, at: generatedAt - 36000 },
  { id: "LG-0212", pnr: "TK4214108", type: "settlement", amountRupees: 680, at: generatedAt - 30000 },
  { id: "LG-0213", pnr: "TK4214145", type: "allocation", amountRupees: 2565, at: generatedAt - 24000 },
  { id: "LG-0214", pnr: "TK4214182", type: "allocation", amountRupees: 615, at: generatedAt - 18000 },
];

const shards: OpsShard[] = [
  { key: "20686|2026-08-29|SL", trainNumber: "20686", classCode: "SL", journeyDate: "2026-08-29", updatedAt: generatedAt - 2000, sequence: 4821, occupiedLegs: 96, berths: 144, defaultStrategy: "greedy-nearest", frozen: false },
  { key: "22998|2026-08-29|3A", trainNumber: "22998", classCode: "3A", journeyDate: "2026-08-29", updatedAt: generatedAt - 4000, sequence: 2210, occupiedLegs: 58, berths: 72, defaultStrategy: "greedy-nearest", frozen: false },
  { key: "16588|2026-08-29|SL", trainNumber: "16588", classCode: "SL", journeyDate: "2026-08-29", updatedAt: generatedAt - 1500, sequence: 3312, occupiedLegs: 112, berths: 144, defaultStrategy: "fifo", frozen: false },
];

export const opsDashboard: OpsDashboard = {
  metrics: {
    legacy,
    revamp,
    overall,
    jainIndex: 0.94,
    stationCounts: { YPR: 21400, SBC: 14800, TK: 12000 },
    invariantOk: true,
    reconciliationOk: true,
    ledgerEntries,
  },
  shards,
  reconciliation: { ok: true, entries: reconciliationEntries },
  generatedAt,
};

// Fragmentation map for train 20686 / SL — built from the 8-station schedule in src/fixtures/trains.ts.
const legs = ["SBC → YPR", "YPR → TK", "TK → TTR", "TTR → ST", "ST → BRC", "BRC → ADI", "ADI → GIMB"];

// 24 representative rows across two coaches; each pattern is a deliberate mix of full, partial, and empty berths.
const occupancyPatterns = [
  "1111111", "1111110", "1111100", "1110000", "1100000", "1000000",
  "0111111", "0011111", "0001111", "0000111", "0000011", "0000001",
  "1111111", "1101011", "1010101", "0110110", "1111000", "0001110",
  "0000000", "0000000", "1100110", "0011001", "1111111", "0100000",
];

function fragmentationRow(index: number, occupancy: string): FragmentationRow {
  const usedLegs = occupancy.split("").filter((leg) => leg === "1").length;
  return {
    berth: index + 1,
    coach: index < 12 ? "S1" : "S2",
    seat: (index % 12) + 1,
    occupancy,
    usedLegs,
    freeLegs: legs.length - usedLegs,
  };
}

export const opsFragmentation: FragmentationResponse = {
  trainId: "20686",
  trainName: "GANDHIDHAM EXP",
  classCode: "SL",
  date: "2026-08-29",
  legs,
  rows: occupancyPatterns.map((pattern, index) => fragmentationRow(index, pattern)),
  generatedAt,
};
