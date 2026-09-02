"use client";

import { SlotChips } from "./SlotChips";
import { ReadBackBar } from "./ReadBackBar";
import { ToolChecklist, type ToolChecklistItem } from "./ToolChecklist";
import { TrainCard } from "./TrainCard";
import { Chip } from "../Chip";
import { useT } from "@/i18n/use-t";
import { isSlotsPart, isNoticePart, isToolPart, isTextPart, type PlannerUIMessage } from "@/agent/stream-parts";
import type { PlanProposal, Slots, TrainResult } from "@/agent/schemas";

export interface ChatThreadProps {
  messages: PlannerUIMessage[];
  slots?: Slots;
  trains?: Record<string, TrainResult>;
  proposal?: PlanProposal | null;
  onUsePlan?: (trainNumber: string, classCode: string) => void;
  onBackup?: (trainNumber: string, classCode: string) => void;
  onSearch?: () => void;
  onChangeSlots?: () => void;
  pending?: boolean;
}

export function ChatThread({
  messages,
  slots,
  trains,
  proposal,
  onUsePlan,
  onBackup,
  onSearch,
  onChangeSlots,
  pending,
}: ChatThreadProps) {
  const t = useT();

  return (
    <ol aria-live="polite" className="space-y-4">
      {messages.map((message, idx) => {
        if (message.role === "user") {
          return (
            <li key={message.id ?? idx} className="flex justify-end">
              <div className="max-w-[80%] rounded-2xl bg-rail p-3 text-chrome space-y-1">
                {message.parts.filter(isTextPart).map((p, pIdx) => (
                  <p key={pIdx} className="text-sm">{p.text}</p>
                ))}
                {message.metadata?.language && (
                  <div className="text-right text-[10px] uppercase text-chrome-muted tracking-wider">{message.metadata.language}</div>
                )}
              </div>
            </li>
          );
        }

        const toolParts = message.parts.filter(isToolPart);
        const firstToolIdx = message.parts.findIndex(isToolPart);
        const toolItems: ToolChecklistItem[] = toolParts.map((tp) => ({
          name: tp.type.slice(5),
          state: (tp.state === "output-available" || tp.state === "output-error" || tp.state === "input-available") ? tp.state : "input-streaming",
          count: tp.type === "tool-search_trains" && tp.state === "output-available" && Array.isArray(tp.output) ? tp.output.length : undefined,
          errorText: tp.state === "output-error" ? (tp as { errorText?: string }).errorText : undefined,
        }));

        return (
          <li key={message.id ?? idx} className="space-y-3">
            {message.parts.map((part, pIdx) => {
              if (isSlotsPart(part)) {
                return (
                  <div key={pIdx} className="space-y-2">
                    <SlotChips slots={part.data} />
                    {part.data.needsConfirm && <ReadBackBar slots={part.data} onSearch={onSearch} onChange={onChangeSlots} />}
                  </div>
                );
              }
              if (isNoticePart(part)) {
                return <p key={pIdx} className="text-xs text-muted">{t(part.data.key, part.data.params)}</p>;
              }
              if (isTextPart(part)) {
                return <p key={pIdx} className="text-sm text-ink whitespace-pre-wrap">{part.text}</p>;
              }
              if (isToolPart(part)) {
                return (
                  <div key={pIdx} className="space-y-3">
                    {pIdx === firstToolIdx && toolItems.length > 0 && <ToolChecklist items={toolItems} />}
                    {part.type === "tool-search_trains" && part.state === "output-available" && Array.isArray(part.output) && (
                      <div className="space-y-3">
                        {part.output.map((train) => {
                          const resolvedTrain = trains?.[train.trainNumber] ?? train;
                          const classCode = slots?.classCode ?? resolvedTrain.classes[0]?.code ?? "SL";
                          const cand = proposal?.candidates?.find((c) => c.trainNumber === resolvedTrain.trainNumber);
                          return (
                            <TrainCard
                              key={resolvedTrain.trainNumber}
                              train={resolvedTrain}
                              classCode={classCode}
                              role={cand?.role}
                              reasons={cand?.reasons?.map((r) => r.text)}
                              warnings={cand?.warnings}
                              onUse={() => onUsePlan?.(resolvedTrain.trainNumber, classCode)}
                              onBackup={() => onBackup?.(resolvedTrain.trainNumber, classCode)}
                            />
                          );
                        })}
                      </div>
                    )}
                    {part.type === "tool-propose_plan" && part.state === "output-available" && part.output && typeof part.output === "object" && "status" in part.output && part.output.status === "not_found" && (
                      <div className="space-y-2 rounded-2xl border border-hairline bg-surface p-4 text-ink">
                        <h3 className="text-sm font-bold">{t("notFound.title")}</h3>
                        <p className="text-xs text-muted">
                          {t("notFound.body", {
                            from: slots?.from?.code ?? "",
                            to: slots?.to?.code ?? "",
                            classLabel: slots?.classCode ? t(`class.${slots.classCode}`) : "",
                          })}
                        </p>
                        {part.output.suggestions && part.output.suggestions.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {part.output.suggestions.map((sug, sIdx) => <Chip key={sIdx} type="button">{sug}</Chip>)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              }
              return null;
            })}
          </li>
        );
      })}
      {pending && (
        <li className="flex items-center gap-2 text-xs text-muted">
          <span className="size-2 rounded-full bg-rail animate-pulse" aria-hidden="true" />
          <span>{t("common.loading")}</span>
        </li>
      )}
    </ol>
  );
}