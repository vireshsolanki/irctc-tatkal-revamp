// Contract between the planner service, the UI and the evals.
// Source of truth: PRD.md §6.2 and docs/10-planner-build-notes.md §5.
// Rules encoded here (PRD D12/D13): the journey date is always tomorrow and is
// set by server code (`locked: true`); the model never chooses it. Required
// slots are origin + destination; class is optional — when any required slot
// is missing the gate asks, no tool runs.
import { z } from "zod";

export const LANGUAGES = ["en", "hi", "gu"] as const;
export const LanguageSchema = z.enum(LANGUAGES);
export type Language = z.infer<typeof LanguageSchema>;

export const CLASS_CODES = ["SL", "3A", "2A", "1A", "CC", "EC", "2S", "3E"] as const;
export const ClassCodeSchema = z.enum(CLASS_CODES);
export type ClassCode = z.infer<typeof ClassCodeSchema>;

/** General quota exists only in Quick mode (/plan/new); the helper is Tatkal-only. */
export const QuotaSchema = z.enum(["TQ", "PT"]);
export type Quota = z.infer<typeof QuotaSchema>;

export const REQUIRED_SLOTS = ["from", "to"] as const;
export const RequiredSlotSchema = z.enum(["from", "to", "classCode"]);
export type RequiredSlot = z.infer<typeof RequiredSlotSchema>;

const ClockSchema = z.string().regex(/^\d{2}:\d{2}$/, "HH:mm");
const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export const StationSlotSchema = z.object({
  query: z.string(),
  code: z.string().optional(),
  candidates: z.array(z.string()).optional(),
  confidence: z.number().min(0).max(1),
});
export type StationSlot = z.infer<typeof StationSlotSchema>;

export const DateSlotSchema = z.object({
  iso: IsoDateSchema,
  label: z.string(),
  locked: z.literal(true),
  /** Another day the person mentioned. Explained, never searched. */
  requested: z.object({ text: z.string(), iso: IsoDateSchema.optional() }).optional(),
});
export type DateSlot = z.infer<typeof DateSlotSchema>;

export const PreferencesSchema = z.object({
  departAfter: ClockSchema.optional(),
  departBefore: ClockSchema.optional(),
  avoidSpecial: z.boolean().optional(),
  maxDelayMin: z.number().int().min(0).optional(),
  lowerBerth: z.boolean().optional(),
});
export type Preferences = z.infer<typeof PreferencesSchema>;

export const SlotsSchema = z.object({
  from: StationSlotSchema.optional(),
  to: StationSlotSchema.optional(),
  date: DateSlotSchema,
  classCode: ClassCodeSchema.optional(),
  passengers: z.number().int().min(1).max(4),
  quota: QuotaSchema,
  /** Required slots still empty or unmatched, in asking order. */
  missing: z.array(RequiredSlotSchema),
  needsConfirm: z.boolean().optional(),
  preferences: PreferencesSchema.optional(),
});
export type Slots = z.infer<typeof SlotsSchema>;

/**
 * What the model is allowed to extract from a message. Nullable rather than
 * optional so the JSON schema stays strict-compatible. Everything else in
 * `Slots` (date, codes, missing, needsConfirm) is computed by guards.ts.
 */
export const ExtractionSchema = z.object({
  from: z.string().nullable(),
  to: z.string().nullable(),
  classCode: ClassCodeSchema.nullable(),
  passengers: z.number().int().min(1).max(9).nullable(),
  quota: QuotaSchema.nullable(),
  dateText: z.string().nullable(),
  departAfter: ClockSchema.nullable(),
  departBefore: ClockSchema.nullable(),
  avoidSpecial: z.boolean().nullable(),
  language: LanguageSchema.nullable(),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

/**
 * This is the ONLY tool the model sees; no date field by design (PRD D12).
 */
export const PlanRequestSchema = z.object({
  from: z.string().min(1).describe("Origin station, city or code exactly as the traveller said it"),
  to: z.string().min(1).describe("Destination station, city or code exactly as the traveller said it"),
  classCode: ClassCodeSchema.optional().describe("Only if the traveller named a class"),
  passengers: z.number().int().min(1).max(4).optional(),
  quota: QuotaSchema.optional(),
  departAfter: ClockSchema.optional().describe("HH:mm earliest departure, e.g. 'raat ko' → 20:00"),
  departBefore: ClockSchema.optional().describe("HH:mm latest departure, e.g. 'subah ki' → 12:00"),
  maxDelayMin: z.number().int().min(0).max(600).optional().describe("Max average lateness in minutes the traveller accepts, e.g. '1hr se kam late' → 60"),
  avoidSpecial: z.boolean().optional(),
  dateText: z.string().optional().describe("The traveller's own words for a day/date if they mentioned one; never a computed date"),
});
export type PlanRequest = z.infer<typeof PlanRequestSchema>;

export const WARNINGS = [
  "special_train",
  "low_confirm_chance",
  "late_arrival",
  "long_delay",
  "fog_season",
  "festival_rush",
  "oversubscribed",
] as const;
export const WarningSchema = z.enum(WARNINGS);
export type Warning = z.infer<typeof WarningSchema>;

export const CandidateSchema = z.object({
  resultId: z.string(),
  trainNumber: z.string().regex(/^\d{5}$/),
  classCode: ClassCodeSchema,
  date: IsoDateSchema,
  role: z.enum(["primary", "backup"]),
  reasons: z.array(z.object({ text: z.string(), resultId: z.string() })).max(3),
  warnings: z.array(WarningSchema),
});
export type Candidate = z.infer<typeof CandidateSchema>;

export const DISCLAIMER =
  "Delay and confirmation figures are estimates from historical patterns, not guarantees." as const;

export const PlanProposalSchema = z.object({
  /** needs_slot ⇒ candidates is empty and question is set. */
  status: z.enum(["found", "needs_slot", "not_found"]),
  slots: SlotsSchema,
  candidates: z.array(CandidateSchema).max(4),
  question: z.string().optional(),
  suggestions: z.array(z.string()).max(3),
  disclaimer: z.literal(DISCLAIMER),
  constraintUnmet: z.array(z.enum(["maxDelayMin", "avoidSpecial", "departAfter", "departBefore"])).optional(),
});
export type PlanProposal = z.infer<typeof PlanProposalSchema>;

export const StatusPhaseSchema = z.enum(["thinking", "asking", "searching", "found", "not_found"]);
export type StatusPhase = z.infer<typeof StatusPhaseSchema>;

export const StatusDataSchema = z.object({
  phase: StatusPhaseSchema,
  from: z.object({ code: z.string(), name: z.string() }).optional(),
  to: z.object({ code: z.string(), name: z.string() }).optional(),
  count: z.number().int().optional(),
});
export type StatusData = z.infer<typeof StatusDataSchema>;

export const SuggestionsDataSchema = z.object({
  items: z.array(z.string()).max(4),
});
export type SuggestionsData = z.infer<typeof SuggestionsDataSchema>;

// ---- Tool outputs (compact shapes the planner returns to the model and UI) ----

export const StationHitSchema = z.object({
  code: z.string(),
  name: z.string(),
  nameHi: z.string().optional(),
  nameGu: z.string().optional(),
  city: z.string().optional(),
  aliases: z.array(z.string()).optional(),
});
export type StationHit = z.infer<typeof StationHitSchema>;

export const AvailabilitySchema = z.object({
  state: z.enum(["AVL", "RAC", "WL", "CLOSED"]),
  value: z.string(),
  confirmChance: z.number().nullable(),
});

export const ReliabilitySummarySchema = z.object({
  avgDelayMin: z.number(),
  onTimePct: z.number(),
});
export type ReliabilitySummary = z.infer<typeof ReliabilitySummarySchema>;

export const StopSchema = z.object({
  code: z.string(),
  name: z.string(),
  time: z.string(),
  dayOffset: z.number().int(),
});
export type Stop = z.infer<typeof StopSchema>;

export const TrainResultSchema = z.object({
  resultId: z.string(),
  trainNumber: z.string(),
  name: z.string(),
  from: z.string(),
  to: z.string(),
  fromCode: z.string(),
  toCode: z.string(),
  date: IsoDateSchema,
  departure: ClockSchema,
  arrival: ClockSchema,
  durationMin: z.number().int(),
  category: z.string(),
  isSpecial: z.boolean(),
  specialReason: z.string().optional(),
  plannedCount: z.number().int(),
  seats: z.number().int(),
  classes: z.array(
    z.object({
      code: ClassCodeSchema,
      label: z.string(),
      fare: z.number().int(),
      tatkalCharge: z.number().int(),
      availability: AvailabilitySchema,
    }),
  ),
  reliability: ReliabilitySummarySchema.optional(),
  /** Weekday indexes the train runs on (0=Sunday … 6=Saturday, exactly as the gateway sends). */
  runsOn: z.array(z.number().int().min(0).max(6)).optional(),
  stops: z.array(StopSchema).optional(),
});
export type TrainResult = z.infer<typeof TrainResultSchema>;

export const ReliabilityRecordSchema = z.object({
  resultId: z.string(),
  trainNumber: z.string(),
  category: z.string(),
  isSpecial: z.boolean(),
  specialReason: z.string().optional(),
  avgDelayMin: z.number(),
  p90DelayMin: z.number(),
  onTimePct30d: z.number(),
  seasonalRisk: z.object({ fogDecJan: z.number(), monsoonJunSep: z.number(), festivalOctNov: z.number() }),
  worstSegment: z.union([z.string(), z.object({ from: z.string(), to: z.string(), reason: z.string().optional() })]).optional(),
  sampleDays: z.number().int(),
  asOf: z.string(),
  source: z.literal("synthetic-v1"),
  illustrative: z.literal(true),
});
export type ReliabilityRecord = z.infer<typeof ReliabilityRecordSchema>;

export const ConfirmationRecordSchema = z.object({
  resultId: z.string(),
  state: z.enum(["AVL", "RAC", "WL", "CLOSED"]),
  waitlistPosition: z.number().int().optional(),
  probability: z.number().min(0).max(1),
  confidence: z.enum(["low", "medium", "high"]),
  basis: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
});
export type ConfirmationRecord = z.infer<typeof ConfirmationRecordSchema>;

export const WindowRecordSchema = z.object({
  resultId: z.string(),
  opensAt: z.string(),
  closesAt: z.string(),
  state: z.enum(["upcoming", "open", "closed"]),
  rule: z.string(),
});
export type WindowRecord = z.infer<typeof WindowRecordSchema>;

export const DigestCandidateSchema = z.object({
  role: z.enum(["primary", "backup"]),
  trainNumber: z.string(),
  name: z.string(),
  departure: z.string(),
  arrival: z.string(),
  durationMin: z.number().int(),
  classCode: ClassCodeSchema,
  fare: z.number().int(),
  availability: z.string(),
  avgDelayMin: z.number().optional(),
  onTimePct: z.number().optional(),
  confirmProbability: z.number().optional(),
  warnings: z.array(WarningSchema),
});
export type DigestCandidate = z.infer<typeof DigestCandidateSchema>;

export const ResultDigestSchema = z.object({
  journeyDate: IsoDateSchema,
  from: z.object({ code: z.string(), name: z.string() }),
  to: z.object({ code: z.string(), name: z.string() }),
  constraints: PreferencesSchema.optional(),
  candidates: z.array(DigestCandidateSchema),
  others: z.array(
    z.object({
      trainNumber: z.string(),
      name: z.string(),
      departure: z.string(),
      arrival: z.string(),
      avgDelayMin: z.number().optional(),
    }),
  ),
  constraintUnmet: z.array(z.string()).optional(),
});
export type ResultDigest = z.infer<typeof ResultDigestSchema>;

/**
 * The digest is the compact, already-validated summary of the last search
 * that the conversation prompt gets instead of raw tool JSON.
 */
export interface SessionContext {
  slots?: Slots;
  digest?: ResultDigest;
  updatedAt: number;
}

export const TOOL_NAMES = [
  "plan_trains",
  "search_stations",
  "search_trains",
  "get_train_reliability",
  "get_confirmation_probability",
  "get_tatkal_window",
  "propose_plan",
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];
