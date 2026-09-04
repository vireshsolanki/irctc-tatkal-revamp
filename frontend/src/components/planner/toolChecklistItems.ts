import type { PlannerPart, ToolPartName } from "@/agent/stream-parts";
import type { ToolChecklistItem } from "./ToolChecklist";

type ToolPart = Extract<PlannerPart, { type: ToolPartName }>;

/**
 * A tool such as get_train_reliability runs once per candidate train, but the
 * checklist reads as one step per tool (per PRD §5.2's progress list), not one
 * line per call. Collapse repeats of the same tool into a single checklist
 * line, escalating to "failed" if any one of its calls errored.
 */
export function buildToolChecklistItems(toolParts: ToolPart[]): ToolChecklistItem[] {
  const items: ToolChecklistItem[] = [];
  const indexByName = new Map<string, number>();

  for (const tp of toolParts) {
    const name = tp.type.slice(5);
    const state: ToolChecklistItem["state"] =
      tp.state === "output-available" || tp.state === "output-error" || tp.state === "input-available"
        ? tp.state
        : "input-streaming";
    const count =
      tp.type === "tool-search_trains" && tp.state === "output-available" && Array.isArray(tp.output)
        ? tp.output.length
        : undefined;
    const errorText = tp.state === "output-error" ? (tp as { errorText?: string }).errorText : undefined;

    const existingIdx = indexByName.get(name);
    if (existingIdx === undefined) {
      indexByName.set(name, items.length);
      items.push({ name, state, count, errorText });
      continue;
    }

    const existing = items[existingIdx];
    items[existingIdx] = {
      name,
      state: existing.state === "output-error" ? "output-error" : state,
      count: count ?? existing.count,
      errorText: existing.errorText ?? errorText,
    };
  }

  return items;
}
