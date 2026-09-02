import {
  DISCLAIMER,
  type ClassCode,
  type ConfirmationRecord,
  type Language,
  type PlanProposal,
  type ReliabilityRecord,
  type Slots,
  type StationHit,
  type TrainResult,
  type WindowRecord,
} from "@/agent/schemas";
import type { PlannerPart, PlannerUIMessage } from "@/agent/stream-parts";
import type { AgentOpsSummary, SavedPlan } from "@/lib/contract";

export const FIXTURE_NOW = "2026-09-04T21:00:00+05:30";
export const FIXTURE_JOURNEY_DATE = "2026-09-05";

// native review pending
export const plannerStations: StationHit[] = [
  { code: "NDLS", name: "New Delhi", nameHi: "नई दिल्ली", nameGu: "નવી દિલ્હી", city: "Delhi", aliases: ["Delhi", "DLI"] },
  { code: "NZM", name: "Hazrat Nizamuddin", nameHi: "हज़रत निज़ामुद्दीन", nameGu: "હઝરત નિઝામુદ્દીન", city: "Delhi", aliases: ["Nizamuddin", "Delhi"] },
  { code: "ANVT", name: "Anand Vihar Terminal", nameHi: "आनंद विहार टर्मिनल", nameGu: "આનંદ વિહાર ટર્મિનલ", city: "Delhi", aliases: ["Anand Vihar", "Delhi"] },
  { code: "DLI", name: "Old Delhi", nameHi: "पुरानी दिल्ली", nameGu: "જૂની દિલ્હી", city: "Delhi", aliases: ["Delhi", "Old Delhi"] },
  { code: "RJPB", name: "Rajendra Nagar Terminal", nameHi: "राजेन्द्र नगर टर्मिनल", nameGu: "રાજેન્દ્ર નગર ટર્મિનલ", city: "Patna", aliases: ["Patna", "Rajendra Nagar"] },
  { code: "PNBE", name: "Patna Junction", nameHi: "पटना जंक्शन", nameGu: "પટના જંકશન", city: "Patna", aliases: ["Patna"] },
  { code: "ADI", name: "Ahmedabad Junction", nameHi: "अहमदाबाद जंक्शन", nameGu: "અમદાવાદ જંકશન", city: "Ahmedabad", aliases: ["Ahmdabad", "Ahmedabad", "Kalupur"] },
  { code: "SBIB", name: "Sabarmati BG", nameHi: "साबरमती बीजी", nameGu: "સાબરમતી બીજી", city: "Ahmedabad", aliases: ["Sabarmati", "Ahmdabad"] },
  { code: "BCT", name: "Mumbai Central", nameHi: "मुंबई सेंट्रल", nameGu: "મુંબઈ સેન્ટ્રલ", city: "Mumbai", aliases: ["Bombay", "Mumbai", "Bombay Central"] },
  { code: "BDTS", name: "Bandra Terminus", nameHi: "बांद्रा टर्मिनस", nameGu: "બાંદ્રા ટર્મિનસ", city: "Mumbai", aliases: ["Bombay", "Mumbai", "Bandra"] },
  { code: "CSMT", name: "Chhatrapati Shivaji Maharaj Terminus", nameHi: "छत्रपति शिवाजी महाराज टर्मिनस", nameGu: "છત્રપતિ શિવાજી મહારાજ ટર્મિનસ", city: "Mumbai", aliases: ["Bombay", "Mumbai", "VT", "CST"] },
  { code: "LTT", name: "Lokmanya Tilak Terminus", nameHi: "लोकमान्य तिलक टर्मिनस", nameGu: "લોમાન્ય તિલક ટર્મિનસ", city: "Mumbai", aliases: ["Bombay", "Mumbai", "Kurla"] },
  { code: "DR", name: "Dadar", nameHi: "दादर", nameGu: "દાદર", city: "Mumbai", aliases: ["Bombay", "Mumbai", "Dadar Central"] },
  { code: "SBC", name: "KSR Bengaluru", nameHi: "केएसआर बेंगलुरु", nameGu: "કેએસઆર બેંગલુરુ", city: "Bengaluru", aliases: ["Bangalore", "Banglore", "Bengaluru", "City Railway Station"] },
  { code: "YPR", name: "Yesvantpur Junction", nameHi: "यशवंतपुर जंक्शन", nameGu: "યશવંતપુર જંકશન", city: "Bengaluru", aliases: ["Bangalore", "Banglore", "Yeshwantpur"] },
  { code: "MAS", name: "MGR Chennai Central", nameHi: "एमजीआर चेन्नई सेंट्रल", nameGu: "એમજીઆર ચેન્નઈ સેન્ટ્રલ", city: "Chennai", aliases: ["Madras", "Chennai", "Chennai Central"] },
  { code: "MS", name: "Chennai Egmore", nameHi: "चेन्नई एग्मोर", nameGu: "ચેન્નઈ એગ્મોર", city: "Chennai", aliases: ["Madras", "Chennai", "Egmore"] },
  { code: "ST", name: "Surat", nameHi: "सूरत", nameGu: "સૂરત", city: "Surat", aliases: ["Surat"] },
  { code: "LKO", name: "Lucknow Charbagh", nameHi: "लखनऊ चारबाग", nameGu: "લખનૌ ચારબાગ", city: "Lucknow", aliases: ["Lucknow"] },
  { code: "BGP", name: "Bhagalpur Junction", nameHi: "भागलपुर जंक्शन", nameGu: "ભાગલપુર જંકશન", city: "Bhagalpur", aliases: ["Bhagalpur"] },
];

export const plannerTrains: Record<string, TrainResult> = {
  "12902": {
    resultId: "r-12902",
    trainNumber: "12902",
    name: "Gujarat Mail",
    from: "Ahmedabad Junction",
    to: "Mumbai Central",
    fromCode: "ADI",
    toCode: "BCT",
    date: "2026-09-05",
    departure: "22:00",
    arrival: "06:45",
    durationMin: 525,
    category: "superfast",
    isSpecial: false,
    plannedCount: 48,
    seats: 70,
    classes: [
      { code: "SL", label: "Sleeper", fare: 254, tatkalCharge: 100, availability: { state: "AVL", value: "AVL 12", confirmChance: 100 } },
      { code: "3A", label: "AC 3 Tier", fare: 670, tatkalCharge: 300, availability: { state: "AVL", value: "AVL 6", confirmChance: 100 } },
      { code: "2A", label: "AC 2 Tier", fare: 956, tatkalCharge: 400, availability: { state: "AVL", value: "AVL 2", confirmChance: 100 } },
    ],
    reliability: { avgDelayMin: 18, onTimePct: 84 },
  },
  "12010": {
    resultId: "r-12010",
    trainNumber: "12010",
    name: "Ahmedabad–Mumbai Central Shatabdi Express",
    from: "Ahmedabad Junction",
    to: "Mumbai Central",
    fromCode: "ADI",
    toCode: "BCT",
    date: "2026-09-05",
    departure: "14:30",
    arrival: "21:35",
    durationMin: 425,
    category: "rajdhani-shatabdi",
    isSpecial: false,
    plannedCount: 12,
    seats: 36,
    classes: [
      { code: "CC", label: "AC Chair Car", fare: 574, tatkalCharge: 172, availability: { state: "AVL", value: "AVL 8", confirmChance: 100 } },
    ],
    reliability: { avgDelayMin: 6, onTimePct: 94 },
  },
  "09562": {
    resultId: "r-09562",
    trainNumber: "09562",
    name: "Okha–Bandra Terminus Weekly Special",
    from: "Ahmedabad Junction",
    to: "Bandra Terminus",
    fromCode: "ADI",
    toCode: "BDTS",
    date: "2026-09-05",
    departure: "21:30",
    arrival: "05:35",
    durationMin: 485,
    category: "special",
    isSpecial: true,
    specialReason: "number_prefix_0",
    plannedCount: 5,
    seats: 70,
    classes: [
      { code: "SL", label: "Sleeper", fare: 509, tatkalCharge: 153, availability: { state: "AVL", value: "AVL 15", confirmChance: 100 } },
      { code: "2A", label: "AC 2 Tier", fare: 1911, tatkalCharge: 500, availability: { state: "WL", value: "WL 3", confirmChance: 45 } },
    ],
    reliability: { avgDelayMin: 55, onTimePct: 48 },
  },
  "12310": {
    resultId: "r-12310",
    trainNumber: "12310",
    name: "New Delhi–Rajendra Nagar Rajdhani Express",
    from: "New Delhi",
    to: "Rajendra Nagar Terminal",
    fromCode: "NDLS",
    toCode: "RJPB",
    date: "2026-09-05",
    departure: "17:10",
    arrival: "06:00",
    durationMin: 770,
    category: "rajdhani-shatabdi",
    isSpecial: false,
    plannedCount: 4,
    seats: 24,
    classes: [
      { code: "3A", label: "AC 3 Tier", fare: 1366, tatkalCharge: 400, availability: { state: "AVL", value: "AVL 4", confirmChance: 100 } },
      { code: "2A", label: "AC 2 Tier", fare: 1952, tatkalCharge: 500, availability: { state: "AVL", value: "AVL 2", confirmChance: 100 } },
    ],
    reliability: { avgDelayMin: 7, onTimePct: 93 },
  },
  "12394": {
    resultId: "r-12394",
    trainNumber: "12394",
    name: "Sampoorna Kranti Express",
    from: "New Delhi",
    to: "Rajendra Nagar Terminal",
    fromCode: "NDLS",
    toCode: "RJPB",
    date: "2026-09-05",
    departure: "17:30",
    arrival: "07:35",
    durationMin: 845,
    category: "superfast",
    isSpecial: false,
    plannedCount: 6,
    seats: 70,
    classes: [
      { code: "SL", label: "Sleeper", fare: 520, tatkalCharge: 156, availability: { state: "AVL", value: "AVL 10", confirmChance: 100 } },
      { code: "3A", label: "AC 3 Tier", fare: 1366, tatkalCharge: 400, availability: { state: "AVL", value: "AVL 5", confirmChance: 100 } },
      { code: "2A", label: "AC 2 Tier", fare: 1952, tatkalCharge: 500, availability: { state: "WL", value: "WL 2", confirmChance: 65 } },
    ],
    reliability: { avgDelayMin: 20, onTimePct: 80 },
  },
  "22406": {
    resultId: "r-22406",
    trainNumber: "22406",
    name: "Anand Vihar–Bhagalpur Garib Rath Express",
    from: "Anand Vihar Terminal",
    to: "Bhagalpur Junction",
    fromCode: "ANVT",
    toCode: "BGP",
    date: "2026-09-05",
    departure: "17:00",
    arrival: "11:30",
    durationMin: 1110,
    category: "garib-rath",
    isSpecial: false,
    plannedCount: 61,
    seats: 24,
    classes: [
      { code: "3A", label: "AC 3 Tier", fare: 1647, tatkalCharge: 400, availability: { state: "WL", value: "WL 18", confirmChance: 35 } },
      { code: "CC", label: "AC Chair Car", fare: 1411, tatkalCharge: 225, availability: { state: "WL", value: "WL 9", confirmChance: 40 } },
    ],
    reliability: { avgDelayMin: 25, onTimePct: 72 },
  },
  "04202": {
    resultId: "r-04202",
    trainNumber: "04202",
    name: "New Delhi–Lucknow Special",
    from: "New Delhi",
    to: "Lucknow Charbagh",
    fromCode: "NDLS",
    toCode: "LKO",
    date: "2026-09-05",
    departure: "23:55",
    arrival: "09:45",
    durationMin: 590,
    category: "special",
    isSpecial: true,
    specialReason: "number_prefix_0",
    plannedCount: 3,
    seats: 70,
    classes: [
      { code: "SL", label: "Sleeper", fare: 256, tatkalCharge: 100, availability: { state: "AVL", value: "AVL 20", confirmChance: 100 } },
      { code: "3A", label: "AC 3 Tier", fare: 673, tatkalCharge: 300, availability: { state: "AVL", value: "AVL 6", confirmChance: 100 } },
      { code: "2A", label: "AC 2 Tier", fare: 962, tatkalCharge: 400, availability: { state: "AVL", value: "AVL 2", confirmChance: 100 } },
    ],
    reliability: { avgDelayMin: 60, onTimePct: 45 },
  },
  "12028": {
    resultId: "r-12028",
    trainNumber: "12028",
    name: "Bengaluru–Chennai Shatabdi Express",
    from: "KSR Bengaluru",
    to: "MGR Chennai Central",
    fromCode: "SBC",
    toCode: "MAS",
    date: "2026-09-05",
    departure: "06:00",
    arrival: "11:00",
    durationMin: 300,
    category: "rajdhani-shatabdi",
    isSpecial: false,
    plannedCount: 5,
    seats: 36,
    classes: [
      { code: "CC", label: "AC Chair Car", fare: 455, tatkalCharge: 137, availability: { state: "AVL", value: "AVL 16", confirmChance: 100 } },
    ],
    reliability: { avgDelayMin: 6, onTimePct: 93 },
  },
  "12658": {
    resultId: "r-12658",
    trainNumber: "12658",
    name: "Bengaluru–Chennai Mail",
    from: "KSR Bengaluru",
    to: "MGR Chennai Central",
    fromCode: "SBC",
    toCode: "MAS",
    date: "2026-09-05",
    departure: "22:45",
    arrival: "04:40",
    durationMin: 355,
    category: "superfast",
    isSpecial: false,
    plannedCount: 8,
    seats: 70,
    classes: [
      { code: "SL", label: "Sleeper", fare: 188, tatkalCharge: 100, availability: { state: "AVL", value: "AVL 14", confirmChance: 100 } },
      { code: "3A", label: "AC 3 Tier", fare: 585, tatkalCharge: 300, availability: { state: "AVL", value: "AVL 8", confirmChance: 100 } },
      { code: "2A", label: "AC 2 Tier", fare: 845, tatkalCharge: 400, availability: { state: "AVL", value: "AVL 4", confirmChance: 100 } },
    ],
    reliability: { avgDelayMin: 16, onTimePct: 83 },
  },
  "12640": {
    resultId: "r-12640",
    trainNumber: "12640",
    name: "Brindavan Express",
    from: "KSR Bengaluru",
    to: "MGR Chennai Central",
    fromCode: "SBC",
    toCode: "MAS",
    date: "2026-09-05",
    departure: "14:30",
    arrival: "20:25",
    durationMin: 355,
    category: "superfast",
    isSpecial: false,
    plannedCount: 4,
    seats: 36,
    classes: [
      { code: "CC", label: "AC Chair Car", fare: 455, tatkalCharge: 137, availability: { state: "AVL", value: "AVL 11", confirmChance: 100 } },
    ],
    reliability: { avgDelayMin: 15, onTimePct: 85 },
  },
};

export const reliabilityRecords: Record<string, ReliabilityRecord> = {
  "12902": {
    resultId: "rel-12902",
    trainNumber: "12902",
    category: "superfast",
    isSpecial: false,
    avgDelayMin: 18,
    p90DelayMin: 35,
    onTimePct30d: 84,
    seasonalRisk: { fogDecJan: 0.1, monsoonJunSep: 0.25, festivalOctNov: 0.2 },
    worstSegment: "ST-BCT",
    sampleDays: 90,
    asOf: "2026-09-01",
    source: "synthetic-v1",
    illustrative: true,
  },
  "12010": {
    resultId: "rel-12010",
    trainNumber: "12010",
    category: "rajdhani-shatabdi",
    isSpecial: false,
    avgDelayMin: 6,
    p90DelayMin: 15,
    onTimePct30d: 94,
    seasonalRisk: { fogDecJan: 0.05, monsoonJunSep: 0.15, festivalOctNov: 0.1 },
    sampleDays: 90,
    asOf: "2026-09-01",
    source: "synthetic-v1",
    illustrative: true,
  },
  "09562": {
    resultId: "rel-09562",
    trainNumber: "09562",
    category: "special",
    isSpecial: true,
    specialReason: "number_prefix_0",
    avgDelayMin: 55,
    p90DelayMin: 95,
    onTimePct30d: 48,
    seasonalRisk: { fogDecJan: 0.2, monsoonJunSep: 0.4, festivalOctNov: 0.35 },
    worstSegment: "ADI-ST",
    sampleDays: 90,
    asOf: "2026-09-01",
    source: "synthetic-v1",
    illustrative: true,
  },
  "12310": {
    resultId: "rel-12310",
    trainNumber: "12310",
    category: "rajdhani-shatabdi",
    isSpecial: false,
    avgDelayMin: 7,
    p90DelayMin: 18,
    onTimePct30d: 93,
    seasonalRisk: { fogDecJan: 0.35, monsoonJunSep: 0.1, festivalOctNov: 0.2 },
    sampleDays: 90,
    asOf: "2026-09-01",
    source: "synthetic-v1",
    illustrative: true,
  },
  "12394": {
    resultId: "rel-12394",
    trainNumber: "12394",
    category: "superfast",
    isSpecial: false,
    avgDelayMin: 20,
    p90DelayMin: 40,
    onTimePct30d: 80,
    seasonalRisk: { fogDecJan: 0.4, monsoonJunSep: 0.2, festivalOctNov: 0.3 },
    sampleDays: 90,
    asOf: "2026-09-01",
    source: "synthetic-v1",
    illustrative: true,
  },
  "22406": {
    resultId: "rel-22406",
    trainNumber: "22406",
    category: "garib-rath",
    isSpecial: false,
    avgDelayMin: 25,
    p90DelayMin: 50,
    onTimePct30d: 72,
    seasonalRisk: { fogDecJan: 0.3, monsoonJunSep: 0.25, festivalOctNov: 0.25 },
    sampleDays: 90,
    asOf: "2026-09-01",
    source: "synthetic-v1",
    illustrative: true,
  },
  "04202": {
    resultId: "rel-04202",
    trainNumber: "04202",
    category: "special",
    isSpecial: true,
    specialReason: "number_prefix_0",
    avgDelayMin: 60,
    p90DelayMin: 110,
    onTimePct30d: 45,
    seasonalRisk: { fogDecJan: 0.45, monsoonJunSep: 0.3, festivalOctNov: 0.3 },
    sampleDays: 90,
    asOf: "2026-09-01",
    source: "synthetic-v1",
    illustrative: true,
  },
  "12028": {
    resultId: "rel-12028",
    trainNumber: "12028",
    category: "rajdhani-shatabdi",
    isSpecial: false,
    avgDelayMin: 6,
    p90DelayMin: 14,
    onTimePct30d: 93,
    seasonalRisk: { fogDecJan: 0.05, monsoonJunSep: 0.1, festivalOctNov: 0.1 },
    sampleDays: 90,
    asOf: "2026-09-01",
    source: "synthetic-v1",
    illustrative: true,
  },
  "12658": {
    resultId: "rel-12658",
    trainNumber: "12658",
    category: "superfast",
    isSpecial: false,
    avgDelayMin: 16,
    p90DelayMin: 32,
    onTimePct30d: 83,
    seasonalRisk: { fogDecJan: 0.05, monsoonJunSep: 0.15, festivalOctNov: 0.15 },
    sampleDays: 90,
    asOf: "2026-09-01",
    source: "synthetic-v1",
    illustrative: true,
  },
  "12640": {
    resultId: "rel-12640",
    trainNumber: "12640",
    category: "superfast",
    isSpecial: false,
    avgDelayMin: 15,
    p90DelayMin: 30,
    onTimePct30d: 85,
    seasonalRisk: { fogDecJan: 0.05, monsoonJunSep: 0.15, festivalOctNov: 0.15 },
    sampleDays: 90,
    asOf: "2026-09-01",
    source: "synthetic-v1",
    illustrative: true,
  },
};

export function confirmationFor(trainNumber: string, classCode: string): ConfirmationRecord {
  const isWL = trainNumber === "22406" || (trainNumber === "09562" && classCode === "2A");
  const probability = isWL ? (trainNumber === "22406" ? 0.35 : 0.45) : 0.95;
  const confidence = isWL ? "medium" : "high";
  return {
    resultId: `conf-${trainNumber}-${classCode}`,
    state: isWL ? "WL" : "AVL",
    waitlistPosition: isWL ? (trainNumber === "22406" ? 18 : 3) : undefined,
    probability,
    confidence,
    basis: {
      historicalConfirmations: 240,
      quotaDemand: isWL ? 1.4 : 0.8,
      seatsLeft: isWL ? 0 : 12,
    },
  };
}

export function windowFor(trainNumber: string, _classCode: string): WindowRecord {
  const train = plannerTrains[trainNumber];
  const departure = train ? train.departure : "22:00";
  return {
    resultId: `win-${trainNumber}`,
    opensAt: "2026-09-04T10:00:00+05:30",
    closesAt: `2026-09-05T${departure}:00+05:30`,
    state: "open",
    rule: "Tatkal opens at 10:00 IST one day before departure.",
  };
}

export const FIXTURE_SCENARIOS = [
  "idle",
  "needs-slot",
  "other-day",
  "confirm-slots",
  "searching",
  "results",
  "not-found",
  "partial-failure",
  "rate-limited",
  "agent-down",
  "saved",
] as const;
export type FixtureScenario = (typeof FIXTURE_SCENARIOS)[number];

export function slotsFor(scenario: FixtureScenario): Slots {
  const baseDate = { iso: "2026-09-05", label: "Tomorrow · Sat 5 Sep", locked: true as const };

  switch (scenario) {
    case "idle":
      return {
        date: baseDate,
        passengers: 1,
        quota: "TQ",
        missing: ["from", "to", "classCode"],
      };

    case "needs-slot":
      return {
        to: { query: "Mumbai", candidates: ["BCT", "BDTS", "CSMT", "LTT"], confidence: 0.9 },
        date: baseDate,
        passengers: 1,
        quota: "TQ",
        missing: ["from", "classCode"],
      };

    case "other-day":
      return {
        from: { query: "Ahmedabad", code: "ADI", confidence: 1 },
        to: { query: "Mumbai", code: "BCT", candidates: ["BCT", "BDTS", "CSMT", "LTT"], confidence: 0.9 },
        date: {
          ...baseDate,
          requested: { text: "agle somvar", iso: "2026-09-07" },
        },
        classCode: "SL",
        passengers: 1,
        quota: "TQ",
        missing: [],
      };

    case "confirm-slots":
      return {
        from: { query: "Ahmedabad", code: "ADI", confidence: 1 },
        to: { query: "Mumbai", code: "BCT", candidates: ["BCT", "BDTS", "CSMT", "LTT"], confidence: 1 },
        date: baseDate,
        classCode: "SL",
        passengers: 3,
        quota: "TQ",
        missing: [],
        needsConfirm: true,
      };

    case "not-found":
      return {
        from: { query: "Surat", code: "ST", confidence: 1 },
        to: { query: "Patna", code: "PNBE", confidence: 1 },
        date: baseDate,
        classCode: "SL",
        passengers: 1,
        quota: "TQ",
        missing: [],
      };

    case "searching":
    case "results":
    case "partial-failure":
    case "saved":
    case "rate-limited":
    case "agent-down":
      return {
        from: { query: "Ahmedabad", code: "ADI", confidence: 1 },
        to: { query: "Mumbai", code: "BCT", candidates: ["BCT", "BDTS", "CSMT", "LTT"], confidence: 1 },
        date: baseDate,
        classCode: "SL",
        passengers: 3,
        quota: "TQ",
        missing: [],
      };
  }
}

export const proposals: Record<FixtureScenario, PlanProposal | null> = {
  idle: null,
  "confirm-slots": null,
  searching: null,
  "rate-limited": null,
  "agent-down": null,

  "needs-slot": {
    status: "needs_slot",
    slots: slotsFor("needs-slot"),
    candidates: [],
    question: "ask.from",
    suggestions: [],
    disclaimer: DISCLAIMER,
  },

  "not-found": {
    status: "not_found",
    slots: slotsFor("not-found"),
    candidates: [],
    suggestions: ["Try Surat → Mumbai", "Try AC 3 tier", "Open Quick mode"],
    disclaimer: DISCLAIMER,
  },

  results: {
    status: "found",
    slots: slotsFor("results"),
    candidates: [
      {
        resultId: "r-12902",
        trainNumber: "12902",
        classCode: "SL",
        date: "2026-09-05",
        role: "primary",
        reasons: [
          { text: "Earliest arrival in Mumbai at 06:45", resultId: "r-12902" },
          { text: "84% on time over past 30 days", resultId: "r-12902" },
          { text: "Available tatkal quota (AVL 12)", resultId: "r-12902" },
        ],
        warnings: [],
      },
      {
        resultId: "r-12010",
        trainNumber: "12010",
        classCode: "CC",
        date: "2026-09-05",
        role: "backup",
        reasons: [
          { text: "Day train reaching at 21:35", resultId: "r-12010" },
          { text: "94% on-time performance", resultId: "r-12010" },
        ],
        warnings: [],
      },
      {
        resultId: "r-09562",
        trainNumber: "09562",
        classCode: "SL",
        date: "2026-09-05",
        role: "backup",
        reasons: [{ text: "Alternative night option arriving at 05:35", resultId: "r-09562" }],
        warnings: ["special_train", "long_delay"],
      },
    ],
    suggestions: [],
    disclaimer: DISCLAIMER,
  },

  saved: null as unknown as PlanProposal,
  "other-day": null as unknown as PlanProposal,

  "partial-failure": {
    status: "found",
    slots: slotsFor("partial-failure"),
    candidates: [
      {
        resultId: "r-12902",
        trainNumber: "12902",
        classCode: "SL",
        date: "2026-09-05",
        role: "primary",
        reasons: [
          { text: "Earliest arrival in Mumbai at 06:45", resultId: "r-12902" },
          { text: "84% on time over past 30 days", resultId: "r-12902" },
          { text: "Available tatkal quota (AVL 12)", resultId: "r-12902" },
        ],
        warnings: [],
      },
      {
        resultId: "r-12010",
        trainNumber: "12010",
        classCode: "CC",
        date: "2026-09-05",
        role: "backup",
        reasons: [{ text: "Day train reaching at 21:35", resultId: "r-12010" }],
        warnings: [],
      },
      {
        resultId: "r-09562",
        trainNumber: "09562",
        classCode: "SL",
        date: "2026-09-05",
        role: "backup",
        reasons: [{ text: "Alternative night option arriving at 05:35", resultId: "r-09562" }],
        warnings: ["special_train", "long_delay"],
      },
    ],
    suggestions: [],
    disclaimer: DISCLAIMER,
  },
};

proposals.saved = proposals.results;
proposals["other-day"] = {
  ...proposals.results!,
  slots: slotsFor("other-day"),
};

export function fixtureParts(scenario: FixtureScenario, language: Language = "en"): PlannerPart[] {
  const textByLang = {
    "needs-slot": {
      en: "Where are you starting from?",
      hi: "कहाँ से चलना है?",
      gu: "ક્યાંથી નીકળવું છે?",
    },
    results: {
      en: "I found 3 trains for your journey. Gujarat Mail (12902) is your best choice with morning arrival.",
      hi: "आपकी यात्रा के लिए 3 ट्रेनें मिली हैं। सुबह पहुँचने के लिए गुजरात मेल (12902) सबसे अच्छा विकल्प है।",
      gu: "તમારી મુસાફરી માટે 3 ટ્રેન મળી છે. સવારે પહોંચવા માટે ગુજરાત મેઇલ (12902) શ્રેષ્ઠ વિકલ્પ છે.",
    },
    "not-found": {
      en: "No trains found for Surat to Patna in Sleeper quota. Try AC classes or alternative routes.",
      hi: "सूरत से पटना के लिए स्लीपर में कोई ट्रेन नहीं मिली। एसी क्लास या अन्य रूट आज़माएँ।",
      gu: "સુરતથી પટના માટે સ્લીપરમાં કોઈ ટ્રેન મળી નથી. એસી અથવા અન્ય રૂટ અજમાવો.",
    },
  };

  switch (scenario) {
    case "idle":
    case "rate-limited":
    case "agent-down":
      return [];

    case "needs-slot":
      return [
        { type: "data-slots", id: "slots", data: slotsFor("needs-slot") },
        { type: "text", text: textByLang["needs-slot"][language], state: "done" },
      ] as PlannerPart[];

    case "confirm-slots":
      return [
        { type: "data-slots", id: "slots", data: slotsFor("confirm-slots") },
      ] as PlannerPart[];

    case "searching":
      return [
        { type: "data-slots", id: "slots", data: slotsFor("searching") },
        {
          type: "tool-search_stations",
          toolCallId: "call_stations_1",
          state: "output-available",
          input: { q: "Ahmedabad" },
          output: plannerStations.filter((s) => s.code === "ADI" || s.code === "BCT"),
        },
        {
          type: "tool-search_trains",
          toolCallId: "call_trains_1",
          state: "input-available",
          input: { from: "ADI", to: "BCT", classCode: "SL", quota: "TQ" },
        },
        {
          type: "tool-get_train_reliability",
          toolCallId: "call_rel_1",
          state: "input-streaming",
          input: { trainNumber: "12902" },
        },
      ] as PlannerPart[];

    case "results":
    case "saved":
      return [
        { type: "data-slots", id: "slots", data: slotsFor("results") },
        {
          type: "tool-search_stations",
          toolCallId: "call_stations_1",
          state: "output-available",
          input: { q: "Ahmedabad" },
          output: plannerStations.filter((s) => s.code === "ADI" || s.code === "BCT"),
        },
        {
          type: "tool-search_trains",
          toolCallId: "call_trains_1",
          state: "output-available",
          input: { from: "ADI", to: "BCT", classCode: "SL", quota: "TQ" },
          output: [plannerTrains["12902"], plannerTrains["12010"], plannerTrains["09562"]],
        },
        {
          type: "tool-get_train_reliability",
          toolCallId: "call_rel_12902",
          state: "output-available",
          input: { trainNumber: "12902" },
          output: reliabilityRecords["12902"],
        },
        {
          type: "tool-get_train_reliability",
          toolCallId: "call_rel_12010",
          state: "output-available",
          input: { trainNumber: "12010" },
          output: reliabilityRecords["12010"],
        },
        {
          type: "tool-get_train_reliability",
          toolCallId: "call_rel_09562",
          state: "output-available",
          input: { trainNumber: "09562" },
          output: reliabilityRecords["09562"],
        },
        {
          type: "tool-get_confirmation_probability",
          toolCallId: "call_conf_12902",
          state: "output-available",
          input: { trainNumber: "12902", classCode: "SL", quota: "TQ" },
          output: confirmationFor("12902", "SL"),
        },
        {
          type: "tool-get_confirmation_probability",
          toolCallId: "call_conf_12010",
          state: "output-available",
          input: { trainNumber: "12010", classCode: "CC", quota: "TQ" },
          output: confirmationFor("12010", "CC"),
        },
        {
          type: "tool-get_confirmation_probability",
          toolCallId: "call_conf_09562",
          state: "output-available",
          input: { trainNumber: "09562", classCode: "SL", quota: "TQ" },
          output: confirmationFor("09562", "SL"),
        },
        {
          type: "tool-get_tatkal_window",
          toolCallId: "call_win_12902",
          state: "output-available",
          input: { trainNumber: "12902", classCode: "SL" },
          output: windowFor("12902", "SL"),
        },
        {
          type: "tool-propose_plan",
          toolCallId: "call_prop_1",
          state: "output-available",
          input: proposals.results!,
          output: proposals.results!,
        },
        { type: "text", text: textByLang.results[language], state: "done" },
      ] as PlannerPart[];

    case "partial-failure":
      return [
        { type: "data-slots", id: "slots", data: slotsFor("partial-failure") },
        {
          type: "tool-search_stations",
          toolCallId: "call_stations_1",
          state: "output-available",
          input: { q: "Ahmedabad" },
          output: plannerStations.filter((s) => s.code === "ADI" || s.code === "BCT"),
        },
        {
          type: "tool-search_trains",
          toolCallId: "call_trains_1",
          state: "output-available",
          input: { from: "ADI", to: "BCT", classCode: "SL", quota: "TQ" },
          output: [plannerTrains["12902"], plannerTrains["12010"], plannerTrains["09562"]],
        },
        {
          type: "tool-get_train_reliability",
          toolCallId: "call_rel_12902",
          state: "output-available",
          input: { trainNumber: "12902" },
          output: reliabilityRecords["12902"],
        },
        {
          type: "tool-get_train_reliability",
          toolCallId: "call_rel_12010",
          state: "output-error",
          input: { trainNumber: "12010" },
          errorText: "Reliability service timed out",
        },
        {
          type: "tool-get_train_reliability",
          toolCallId: "call_rel_09562",
          state: "output-available",
          input: { trainNumber: "09562" },
          output: reliabilityRecords["09562"],
        },
        {
          type: "tool-get_confirmation_probability",
          toolCallId: "call_conf_12902",
          state: "output-available",
          input: { trainNumber: "12902", classCode: "SL", quota: "TQ" },
          output: confirmationFor("12902", "SL"),
        },
        {
          type: "tool-get_confirmation_probability",
          toolCallId: "call_conf_12010",
          state: "output-available",
          input: { trainNumber: "12010", classCode: "CC", quota: "TQ" },
          output: confirmationFor("12010", "CC"),
        },
        {
          type: "tool-get_confirmation_probability",
          toolCallId: "call_conf_09562",
          state: "output-available",
          input: { trainNumber: "09562", classCode: "SL", quota: "TQ" },
          output: confirmationFor("09562", "SL"),
        },
        {
          type: "tool-get_tatkal_window",
          toolCallId: "call_win_12902",
          state: "output-available",
          input: { trainNumber: "12902", classCode: "SL" },
          output: windowFor("12902", "SL"),
        },
        {
          type: "tool-propose_plan",
          toolCallId: "call_prop_1",
          state: "output-available",
          input: proposals["partial-failure"]!,
          output: proposals["partial-failure"]!,
        },
        { type: "text", text: textByLang.results[language], state: "done" },
      ] as PlannerPart[];

    case "other-day": {
      const resultsParts = fixtureParts("results", language);
      return [
        { type: "data-slots", id: "slots", data: slotsFor("other-day") },
        { type: "data-notice", id: "notice", data: { key: "note.otherDay", params: { day: "Monday 7 Sep" } } },
        ...resultsParts.slice(1),
      ] as PlannerPart[];
    }

    case "not-found":
      return [
        { type: "data-slots", id: "slots", data: slotsFor("not-found") },
        {
          type: "tool-search_stations",
          toolCallId: "call_stations_st",
          state: "output-available",
          input: { q: "Surat" },
          output: plannerStations.filter((s) => s.code === "ST" || s.code === "PNBE"),
        },
        {
          type: "tool-search_trains",
          toolCallId: "call_trains_st",
          state: "output-available",
          input: { from: "ST", to: "PNBE", classCode: "SL", quota: "TQ" },
          output: [],
        },
        {
          type: "tool-propose_plan",
          toolCallId: "call_prop_nf",
          state: "output-available",
          input: proposals["not-found"]!,
          output: proposals["not-found"]!,
        },
        { type: "text", text: textByLang["not-found"][language], state: "done" },
      ] as PlannerPart[];
  }
}

export function fixtureError(scenario: FixtureScenario): {
  status: number;
  message: string;
  recovery: string;
  retryAfter?: number;
} | null {
  if (scenario === "rate-limited") {
    return {
      status: 429,
      message: "Too many requests.",
      recovery: "Wait a minute and try again.",
      retryAfter: 60,
    };
  }
  if (scenario === "agent-down") {
    return {
      status: 503,
      message: "The planner is busy.",
      recovery: "Use Quick mode to book without the helper.",
    };
  }
  return null;
}

export function fixtureMessages(scenario: FixtureScenario, language: Language = "en"): PlannerUIMessage[] {
  const userPrompts: Record<FixtureScenario, Record<Language, string>> = {
    idle: { en: "Hi", hi: "नमस्ते", gu: "નમસ્તે" },
    "needs-slot": { en: "I want to go to Mumbai", hi: "मुंबई जाना है", gu: "મુંબઈ જવું છે" },
    "other-day": { en: "Next Monday Ahmedabad to Mumbai sleeper", hi: "अगले सोमवार अहमदाबाद से मुंबई स्लीपर", gu: "આવતા સોમવારે અમદાવાદથી મુંબઈ સ્લીપર" },
    "confirm-slots": { en: "Book 3 tickets Ahmedabad to Mumbai in sleeper", hi: "अहमदाबाद से मुंबई स्लीपर में 3 टिकट बुक करें", gu: "અમદાવાદથી મુંબઈ સ્લીપરમાં 3 ટિકિટ બુક કરો" },
    searching: { en: "Find trains from Ahmedabad to Mumbai in sleeper", hi: "अहमदाबाद से मुंबई स्लीपर ट्रेन खोजें", gu: "અમદાવાદથી મુંબઈ સ્લીપર ટ્રેન શોધો" },
    results: { en: "Find trains from Ahmedabad to Mumbai tomorrow in sleeper", hi: "कल अहमदाबाद से मुंबई स्लीपर ट्रेन खोजें", gu: "કાલે અમદાવાદથી મુંબઈ સ્લીપર ટ્રેન શોધો" },
    "not-found": { en: "Find sleeper train from Surat to Patna tomorrow", hi: "कल सूरत से पटना स्लीपर ट्रेन खोजें", gu: "કાલે સુરતથી પટના સ્લીપર ટ્રેન શોધો" },
    "partial-failure": { en: "Find trains Ahmedabad to Mumbai tomorrow in sleeper", hi: "कल अहमदाबाद से मुंबई स्लीपर ट्रेन खोजें", gu: "કાલે અમદાવાદથી મુંબઈ स्લીપર ट्रेन खोजें" },
    "rate-limited": { en: "Check tickets", hi: "टिकट चेक करें", gu: "ટિકિટ તપાસો" },
    "agent-down": { en: "Check tickets", hi: "टिकट चेक करें", gu: "ટિકિટ તપાસો" },
    saved: { en: "Find trains from Ahmedabad to Mumbai tomorrow in sleeper", hi: "कल अहमदाबाद से मुंबई स्लीपर ट्रेन खोजें", gu: "કાલે અમદાવાદથી મુંબઈ સ્લીપર ટ્રેન શોધો" },
  };

  const userMsg: PlannerUIMessage = {
    id: "u1",
    role: "user",
    metadata: { language, sessionId: "sess_fixture" },
    parts: [{ type: "text", text: userPrompts[scenario][language], state: "done" }],
  };

  const parts = fixtureParts(scenario, language);
  if (parts.length === 0) {
    return [userMsg];
  }

  const assistantMsg: PlannerUIMessage = {
    id: "a1",
    role: "assistant",
    metadata: { language, sessionId: "sess_fixture" },
    parts,
  };

  return [userMsg, assistantMsg];
}

export const fixtureSavedPlan: SavedPlan = {
  id: "plan_a1b2c3d4e5f6",
  trainId: "12902",
  classCode: "SL",
  date: "2026-09-05",
  fromCode: "ADI",
  toCode: "BCT",
  passengerIds: ["anita", "ravi", "meera"],
  paymentMethodId: "railwallet-primary",
  farePerPassenger: 354,
  fallbackOrder: ["same-train-class", "other-train", "waitlist"],
  origin: { sessionId: "sess_fixture", language: "gu" },
  status: "scheduled",
  createdAt: Date.parse(FIXTURE_NOW),
};

export const fixtureAgentOps: AgentOpsSummary = {
  sessions24h: 1240,
  turns24h: 3980,
  toolCalls24h: 12400,
  p50TurnMs: 2400,
  groundingRejections: 7,
  fallbacks: 3,
  sttSeconds: 5100,
  generatedAt: Date.parse(FIXTURE_NOW),
};
