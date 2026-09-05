// AGENT_MOCK=1 path (PRD §11 Day 0/1 proof, build notes §13 file map). Picks a fixture
// scenario from `src/fixtures/agent.ts` by simple text rules and writes its parts to a
// UI message stream writer with small gaps, so the mock path looks and feels like the
// real streamed pipeline without ever calling Sarvam. It still honours the gate rules
// the fixtures encode (a needs-slot scenario carries zero tool parts, etc.) because the
// fixtures themselves were authored that way (frontend/src/fixtures/agent.ts).
import type { UIMessageStreamWriter } from "ai";
import { fixtureParts, type FixtureScenario } from "@/fixtures/agent";
import type { Language, Slots } from "./schemas";
import { isToolPart, type PlannerPart, type PlannerUIMessage, type ToolPartName } from "./stream-parts";
import { classifyTurn } from "./turn-type";

const DEFAULT_GAP_MS = 150;

function matchesToken(text: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?=[^\\p{L}\\p{N}]|$)`, "iu");
  return pattern.test(text);
}

const SURAT_WORDS = ["surat", "सूरत", "સુરત"];
const PATNA_WORDS = ["patna", "पटना", "પટના"];
const OTHER_DAY_WORDS = [
  "agle somvar",
  "aavta somvar",
  "next monday",
  "अगले सोमवार",
  "આવતા સોમવાર",
  "parso",
  "parson",
  "परसों",
  "parme",
  "પરમે",
  "narso",
  "narson",
  "नरसों",
];
const ORIGIN_WORDS = ["se", "from", "થી", "से"];

/**
 * Chooses a fixture scenario for a mock-mode turn by simple rules (PRD §11 day-0/1
 * proof list). Order matches the spec: not-found route, then a confirm turn, then an
 * other-day mention, then a missing origin, else confirm-slots.
 */
export function mockScenarioFor(text: string, previousSlots?: Slots): FixtureScenario {
  const trimmed = (text ?? "").trim();

  if (classifyTurn(trimmed, null) === "greeting") {
    return "greeting";
  }

  const mentionsSurat = SURAT_WORDS.some((w) => matchesToken(trimmed, w));
  const mentionsPatna = PATNA_WORDS.some((w) => matchesToken(trimmed, w));
  if (mentionsSurat && mentionsPatna) {
    return "not-found";
  }

  if (OTHER_DAY_WORDS.some((w) => matchesToken(trimmed, w))) {
    return "other-day";
  }

  if (classifyTurn(trimmed, null) === "question") {
    return "chat";
  }

  const hasOrigin = ORIGIN_WORDS.some((w) => matchesToken(trimmed, w)) || Boolean(previousSlots?.from?.code);
  if (!hasOrigin) {
    return "needs-slot";
  }

  return "results";
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Writes a complete text block as start/delta/end chunks. Exported for reuse by
 * pipeline.ts's ask/confirm short-circuits, which write plain templated text the
 * same way the mock path does (no streamText call involved). */
export function writeTextPart(writer: UIMessageStreamWriter<PlannerUIMessage>, id: string, text: string): void {
  writer.write({ type: "text-start", id });
  if (text) writer.write({ type: "text-delta", id, delta: text });
  writer.write({ type: "text-end", id });
}

function writeToolPart(
  writer: UIMessageStreamWriter<PlannerUIMessage>,
  part: Extract<PlannerPart, { type: ToolPartName }>,
): void {
  const toolName = part.type.slice("tool-".length);
  const { toolCallId, state } = part;

  writer.write({ type: "tool-input-start", toolCallId, toolName });
  if (state === "input-streaming") return;

  writer.write({ type: "tool-input-available", toolCallId, toolName, input: part.input });
  if (state === "input-available") return;

  if (state === "output-available") {
    writer.write({ type: "tool-output-available", toolCallId, output: part.output });
  } else if (state === "output-error") {
    writer.write({ type: "tool-output-error", toolCallId, errorText: part.errorText ?? "The check failed." });
  }
}

/**
 * Writes `fixtureParts(scenario, language)` to `writer` with small gaps between parts,
 * so mock mode mimics the shape of a real streamed turn (data-slots, tool-* progress,
 * then the closing text).
 */
export async function writeFixtureParts(
  writer: UIMessageStreamWriter<PlannerUIMessage>,
  scenario: FixtureScenario,
  language: Language,
  gapMs: number = DEFAULT_GAP_MS,
): Promise<void> {
  const parts = fixtureParts(scenario, language);
  let textIndex = 0;

  for (const part of parts) {
    await delay(gapMs);

    if (part.type === "data-slots") {
      writer.write({ type: "data-slots", id: part.id, data: part.data });
      continue;
    }

    if (part.type === "data-notice") {
      writer.write({ type: "data-notice", id: part.id, data: part.data });
      continue;
    }

    if (part.type === "data-status") {
      writer.write({ type: "data-status", id: part.id, data: part.data });
      continue;
    }

    if (part.type === "data-suggestions") {
      writer.write({ type: "data-suggestions", id: part.id, data: part.data });
      continue;
    }

    if (part.type === "text") {
      writeTextPart(writer, `mock-text-${scenario}-${textIndex}`, part.text);
      textIndex += 1;
      continue;
    }

    if (isToolPart(part)) {
      writeToolPart(writer, part);
    }
  }
}
