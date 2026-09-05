"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { SlotChips } from "./SlotChips";
import { ThinkingCard } from "./ThinkingCard";
import { TrainCard } from "./TrainCard";
import { QuickReplies } from "./QuickReplies";
import { buildToolChecklistItems } from "./toolChecklistItems";
import { Chip } from "../Chip";
import { useT } from "@/i18n/use-t";
import {
  isSlotsPart,
  isNoticePart,
  isToolPart,
  isTextPart,
  isStatusPart,
  isSuggestionsPart,
  type PlannerUIMessage,
} from "@/agent/stream-parts";
import type { PlanProposal, Slots, TrainResult } from "@/agent/schemas";

export interface ChatThreadProps {
  messages: PlannerUIMessage[];
  slots?: Slots;
  trains?: Record<string, TrainResult>;
  proposal?: PlanProposal | null;
  classChoice?: Record<string, string>;
  onPickClass?: (trainNumber: string, classCode: string) => void;
  onBook?: (trainNumber: string, classCode: string) => void;
  onBackup?: (trainNumber: string, classCode: string) => void;
  onQuickReply?: (text: string) => void;
  pending?: boolean;
  leadingMessages?: PlannerUIMessage[];
}

function formatKolkataTime(at?: number): string | null {
  if (!at) return null;
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(at));
  } catch {
    return null;
  }
}

interface AssistantBubbleProps {
  message: PlannerUIMessage;
  isLastAssistant: boolean;
  slots?: Slots;
  showSlots?: boolean;
  trains?: Record<string, TrainResult>;
  proposal?: PlanProposal | null;
  classChoice?: Record<string, string>;
  onPickClass?: (trainNumber: string, classCode: string) => void;
  onBook?: (trainNumber: string, classCode: string) => void;
  onBackup?: (trainNumber: string, classCode: string) => void;
  onQuickReply?: (text: string) => void;
  pending?: boolean;
}

function AssistantBubble({
  message,
  isLastAssistant,
  slots,
  showSlots = true,
  trains,
  proposal,
  classChoice,
  onPickClass,
  onBook,
  onBackup,
  onQuickReply,
  pending,
}: AssistantBubbleProps) {
  const t = useT();
  const [showMore, setShowMore] = useState(false);

  const timeStr = formatKolkataTime(message.metadata?.at);

  const statusParts = message.parts.filter(isStatusPart);
  const lastStatus = statusParts.length > 0 ? statusParts[statusParts.length - 1].data : null;

  const toolParts = message.parts.filter(isToolPart);
  const checklist = toolParts.length > 0 ? buildToolChecklistItems(toolParts) : undefined;

  const slotPart = message.parts.find(isSlotsPart);
  const activeSlots = slotPart ? slotPart.data : slots;

  const proposePart = message.parts.find((p) => p.type === "tool-propose_plan");
  const msgProposal: PlanProposal | null =
    proposePart && proposePart.state === "output-available" && proposePart.output
      ? (proposePart.output as PlanProposal)
      : (proposal ?? null);

  const searchTrainsPart = message.parts.find((p) => p.type === "tool-search_trains");
  const allSearchTrains: TrainResult[] =
    searchTrainsPart && searchTrainsPart.state === "output-available" && Array.isArray(searchTrainsPart.output)
      ? searchTrainsPart.output
      : [];

  const candidates = [...(msgProposal?.candidates ?? [])].sort((a, b) =>
    a.role === "primary" ? -1 : b.role === "primary" ? 1 : 0,
  );
  const candNumbers = new Set(candidates.map((c) => c.trainNumber));
  const remainingTrains = allSearchTrains.filter((tr) => !candNumbers.has(tr.trainNumber));

  const sugPart = message.parts.find(isSuggestionsPart);
  const suggestions = sugPart?.data.items;

  return (
    <div className="w-full max-w-full space-y-3 rounded-2xl border border-hairline bg-surface p-4 text-ink sm:max-w-[92%]">
      <div className="flex items-center justify-between border-b border-hairline/60 pb-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-saffron shrink-0" aria-hidden="true" />
          <span className="text-sm font-bold text-ink">{t("assistant.name")}</span>
          <span className="text-xs text-muted">/</span>
          <span className="text-xs text-muted">{t("assistant.role")}</span>
          <span className="size-2 rounded-full bg-clear inline-block ml-0.5" aria-label="Online" />
        </div>
      </div>

      {showSlots && activeSlots && <SlotChips slots={activeSlots} />}

      {message.parts.filter(isNoticePart).map((p, pIdx) => (
        <p key={pIdx} className="text-xs text-muted">{t(p.data.key, p.data.params)}</p>
      ))}

      {lastStatus && <ThinkingCard status={lastStatus} checklist={checklist} />}

      {message.parts.filter(isTextPart).map((p, pIdx) => (
        <p key={pIdx} className="text-sm text-ink whitespace-pre-wrap">{p.text}</p>
      ))}

      {msgProposal?.status === "not_found" && (
        <div className="space-y-2 rounded-2xl border border-hairline bg-canvas p-4 text-ink">
          <h3 className="text-sm font-bold">{t("notFound.title")}</h3>
          <p className="text-xs text-muted">
            {t("notFound.body", {
              from: activeSlots?.from?.code ?? "",
              to: activeSlots?.to?.code ?? "",
              classLabel: activeSlots?.classCode ? t(`class.${activeSlots.classCode}`) : "",
            })}
          </p>
          {msgProposal.suggestions && msgProposal.suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {msgProposal.suggestions.map((sug, sIdx) => (
                <Chip key={sIdx} type="button" onClick={() => onQuickReply?.(sug)}>{sug}</Chip>
              ))}
            </div>
          )}
        </div>
      )}

      {candidates.length > 0 && (
        <div className="space-y-3 pt-1">
          <p className="text-sm font-medium text-ink">{t("results.intro")}</p>
          {candidates.map((cand) => {
            const resolvedTrain = trains?.[cand.trainNumber] ?? allSearchTrains.find((tr) => tr.trainNumber === cand.trainNumber);
            if (!resolvedTrain) return null;
            const currentClass = classChoice?.[resolvedTrain.trainNumber] ?? cand.classCode;
            return (
              <TrainCard
                key={cand.resultId || resolvedTrain.trainNumber}
                train={resolvedTrain}
                classCode={cand.classCode}
                selectedClass={currentClass}
                role={cand.role}
                reasons={cand.reasons?.map((r) => r.text)}
                warnings={cand.warnings}
                onPickClass={(code) => onPickClass?.(resolvedTrain.trainNumber, code)}
                onBook={() => onBook?.(resolvedTrain.trainNumber, currentClass)}
                onBackup={() => onBackup?.(resolvedTrain.trainNumber, currentClass)}
              />
            );
          })}

          {remainingTrains.length > 0 && (
            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={() => setShowMore(!showMore)}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-hairline bg-canvas px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface focus-visible:outline-saffron"
              >
                {showMore
                  ? t("card.showLess")
                  : remainingTrains.length === 1
                    ? t("card.showMoreOne")
                    : t("card.showMore", { count: remainingTrains.length })}
              </button>

              {showMore && (
                <div className="space-y-3 pt-1">
                  {remainingTrains.map((train) => {
                    const currentClass = classChoice?.[train.trainNumber] ?? train.classes[0]?.code ?? "SL";
                    return (
                      <TrainCard
                        key={train.trainNumber}
                        train={train}
                        classCode={train.classes[0]?.code ?? "SL"}
                        selectedClass={currentClass}
                        role="backup"
                        onPickClass={(code) => onPickClass?.(train.trainNumber, code)}
                        onBook={() => onBook?.(train.trainNumber, currentClass)}
                        onBackup={() => onBackup?.(train.trainNumber, currentClass)}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {isLastAssistant && !pending && suggestions && suggestions.length > 0 && (
        <div className="pt-2">
          <QuickReplies items={suggestions} onPick={(text) => onQuickReply?.(text)} />
        </div>
      )}

      {timeStr && (
        <div className="text-left text-[10px] text-muted tabular-nums pt-1">
          {timeStr}
        </div>
      )}
    </div>
  );
}

export function ChatThread({
  messages,
  slots,
  trains,
  proposal,
  classChoice,
  onPickClass,
  onBook,
  onBackup,
  onQuickReply,
  pending = false,
  leadingMessages,
}: ChatThreadProps) {
  const t = useT();

  const displayMessages =
    leadingMessages && leadingMessages.length > 0 && messages.length === 0
      ? leadingMessages
      : messages;

  const lastAssistantIdx = displayMessages
    .map((m, i) => (m.role === "assistant" ? i : -1))
    .filter((i) => i >= 0)
    .pop();

  const lastMsg = displayMessages[displayMessages.length - 1];
  const lastMsgHasStatus = lastMsg && lastMsg.role === "assistant" && lastMsg.parts.some(isStatusPart);
  const showPendingPlaceholder = pending && !lastMsgHasStatus;

  return (
    <div className="space-y-4">
      <div className="flex justify-center my-1">
        <span className="rounded-full border border-hairline bg-surface px-3 py-1 text-xs font-medium text-muted shadow-xs">
          {t("thread.today")}
        </span>
      </div>

      <ol aria-live="polite" className="space-y-4">
        {displayMessages.map((message, idx) => {
          const timeStr = formatKolkataTime(message.metadata?.at);

          if (message.role === "user") {
            return (
              <li key={message.id ?? idx} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl bg-rail p-3.5 text-chrome space-y-1">
                  {message.parts.filter(isTextPart).map((p, pIdx) => (
                    <p key={pIdx} className="text-sm whitespace-pre-wrap">{p.text}</p>
                  ))}
                  {timeStr && (
                    <div className="text-right text-[10px] text-chrome-muted tabular-nums pt-0.5">
                      {timeStr}
                    </div>
                  )}
                </div>
              </li>
            );
          }

          const showSlots = displayMessages.slice(0, idx + 1).some((m) => m.parts.some(isSlotsPart));

          return (
            <li key={message.id ?? idx} className="flex justify-start">
              <AssistantBubble
                message={message}
                isLastAssistant={idx === lastAssistantIdx}
                slots={slots}
                showSlots={showSlots}
                trains={trains}
                proposal={proposal}
                classChoice={classChoice}
                onPickClass={onPickClass}
                onBook={onBook}
                onBackup={onBackup}
                onQuickReply={onQuickReply}
                pending={pending}
              />
            </li>
          );
        })}

        {showPendingPlaceholder && (
          <li className="flex justify-start">
            <div className="w-full max-w-full space-y-3 rounded-2xl border border-hairline bg-surface p-4 text-ink sm:max-w-[92%]">
              <div className="flex items-center justify-between border-b border-hairline/60 pb-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-saffron shrink-0" aria-hidden="true" />
                  <span className="text-sm font-bold text-ink">{t("assistant.name")}</span>
                  <span className="text-xs text-muted">/</span>
                  <span className="text-xs text-muted">{t("assistant.role")}</span>
                  <span className="size-2 rounded-full bg-clear inline-block ml-0.5" />
                </div>
              </div>
              <ThinkingCard status={{ phase: "thinking" }} pending={true} />
            </div>
          </li>
        )}
      </ol>
    </div>
  );
}