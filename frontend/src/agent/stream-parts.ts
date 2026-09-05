// UI message parts streamed by POST /api/agent/chat (AI SDK v7 UI message stream).
// The UI renders exactly these parts; the planner service emits exactly these parts.
// Names follow the SDK convention: `data-<name>` for data parts, `tool-<toolName>` for tool parts.
import type { UIMessage, UIMessagePart } from "ai";
import type {
  ConfirmationRecord,
  Language,
  PlanProposal,
  PlanRequest,
  Quota,
  ReliabilityRecord,
  RequiredSlot,
  Slots,
  StationHit,
  StatusData,
  SuggestionsData,
  TrainResult,
  WindowRecord,
} from "./schemas";

/** `data-slots` is sent as soon as slots are extracted; `data-notice` carries an i18n key the UI renders as a system line. */
export type PlannerData = {
  slots: Slots;
  notice: { key: string; params?: Record<string, string> };
  status: StatusData;
  suggestions: SuggestionsData;
};

/** Tool input/output shapes. No tool accepts a date: the service injects tomorrow (PRD D12). */
export type PlannerTools = {
  plan_trains: {
    input: PlanRequest;
    output: {
      status: "asking" | "searching" | "not_found" | "found";
      count?: number;
      missing?: RequiredSlot[];
    };
  };
  search_stations: { input: { q: string; limit?: number }; output: StationHit[] };
  search_trains: {
    input: {
      from: string;
      to: string;
      classCode?: string;
      quota?: Quota;
      departAfter?: string;
      departBefore?: string;
      limit?: number;
    };
    output: TrainResult[];
  };
  get_train_reliability: { input: { trainNumber: string }; output: ReliabilityRecord };
  get_confirmation_probability: {
    input: { trainNumber: string; classCode: string; quota?: Quota };
    output: ConfirmationRecord;
  };
  get_tatkal_window: { input: { trainNumber: string; classCode: string }; output: WindowRecord };
  propose_plan: { input: PlanProposal; output: PlanProposal };
};

export type PlannerMetadata = {
  language: Language;
  sessionId: string;
  turnId?: string;
  /** Epoch ms the assistant turn started; UI shows HH:mm. */
  at?: number;
};

export type PlannerUIMessage = UIMessage<PlannerMetadata, PlannerData, PlannerTools>;
export type PlannerPart = UIMessagePart<PlannerData, PlannerTools>;

export const PART_SLOTS = "data-slots" as const;
export const PART_NOTICE = "data-notice" as const;
export const PART_STATUS = "data-status" as const;
export const PART_SUGGESTIONS = "data-suggestions" as const;
export const TOOL_PART_NAMES = [
  "tool-plan_trains",
  "tool-search_stations",
  "tool-search_trains",
  "tool-get_train_reliability",
  "tool-get_confirmation_probability",
  "tool-get_tatkal_window",
  "tool-propose_plan",
] as const;
export type ToolPartName = (typeof TOOL_PART_NAMES)[number];

export type ToolPartState = "input-streaming" | "input-available" | "output-available" | "output-error";

export function isSlotsPart(part: PlannerPart): part is Extract<PlannerPart, { type: "data-slots" }> {
  return part.type === PART_SLOTS;
}

export function isNoticePart(part: PlannerPart): part is Extract<PlannerPart, { type: "data-notice" }> {
  return part.type === PART_NOTICE;
}

export function isStatusPart(part: PlannerPart): part is Extract<PlannerPart, { type: "data-status" }> {
  return part.type === PART_STATUS;
}

export function isSuggestionsPart(part: PlannerPart): part is Extract<PlannerPart, { type: "data-suggestions" }> {
  return part.type === PART_SUGGESTIONS;
}

export function isToolPart(part: PlannerPart): part is Extract<PlannerPart, { type: ToolPartName }> {
  return (TOOL_PART_NAMES as readonly string[]).includes(part.type);
}

export function isTextPart(part: PlannerPart): part is Extract<PlannerPart, { type: "text" }> {
  return part.type === "text";
}

/** Request body the UI sends with every turn (via DefaultChatTransport `body`). */
export interface ChatRequestBody {
  sessionId: string;
  language: Language;
  /** Dev/demo clock override, same semantics as `?now=` elsewhere. */
  now?: string;
  messages: PlannerUIMessage[];
}
