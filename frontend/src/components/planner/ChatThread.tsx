"use client";

import { useState, type ReactNode } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { SlotChips } from "./SlotChips";
import { ThinkingCard } from "./ThinkingCard";
import { TrainCard } from "./TrainCard";
import { QuickReplies } from "./QuickReplies";
import { buildToolChecklistItems } from "./toolChecklistItems";
import { Button } from "../Button";
import { Chip } from "../Chip";
import { useT } from "@/i18n/use-t";
import { messageEnter, cardEnter, createStagger } from "@/lib/motion";
import { useEnter } from "@/lib/use-enter";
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
  passengers?: number;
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

const CANDIDATE_STAGGER = createStagger(0.06);

export interface AssistantShellProps {
  children: ReactNode;
  timeStr?: string | null;
  className?: string;
}

export function AssistantShell({ children, timeStr, className = "" }: AssistantShellProps) {
  const t = useT();
  const onlineKey = t("assistant.online");
  const onlineAria = !onlineKey || onlineKey === "assistant.online" ? "Online" : onlineKey;

  return (
    <div
      className={`w-full max-w-full space-y-3 rounded-card border border-hairline bg-surface p-5 text-ink shadow-level-1 sm:max-w-[92%] ${className}`.trim()}
    >
      <div className="flex items-center justify-between border-b border-hairline/60 pb-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-saffron shrink-0" aria-hidden="true" />
          <span className="text-[13px] font-semibold text-ink">{t("assistant.name")}</span>
          <span className="text-xs text-muted">/</span>
          <span className="text-xs text-muted">{t("assistant.role")}</span>
          <span className="size-2 rounded-full bg-clear inline-block ml-0.5" aria-label={onlineAria} />
        </div>
      </div>
      {children}
      {timeStr && (
        <div className="text-left text-[10px] text-muted tabular-nums pt-1">
          {timeStr}
        </div>
      )}
    </div>
  );
}

function Enter({
  children,
  variants = messageEnter,
  delay = 0,
  className,
}: {
  children: ReactNode;
  variants?: typeof messageEnter;
  delay?: number;
  className?: string;
}) {
  const enter = useEnter(variants, delay);
  return (
    <motion.div {...enter} className={className}>
      {children}
    </motion.div>
  );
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
  passengers?: number;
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
  passengers,
  showSlots = true,
  trains,
  classChoice,
  onPickClass,
  onBook,
  onBackup,
  onQuickReply,
  pending,
}: AssistantBubbleProps) {
  const t = useT();
  const reduced = useReducedMotion();
  const [showMore, setShowMore] = useState(false);

  const timeStr = formatKolkataTime(message.metadata?.at);

  const statusParts = message.parts.filter(isStatusPart);
  const lastStatus = statusParts.length > 0 ? statusParts[statusParts.length - 1].data : null;

  const toolParts = message.parts.filter(isToolPart);
  const checklist = toolParts.length > 0 ? buildToolChecklistItems(toolParts) : undefined;

  const slotPart = message.parts.find(isSlotsPart);
  const activeSlots = slotPart ? slotPart.data : slots;
  const effectivePassengers = passengers ?? activeSlots?.passengers;

  const proposePart = message.parts.find((p) => p.type === "tool-propose_plan");
  const msgProposal: PlanProposal | null =
    proposePart && proposePart.state === "output-available" && proposePart.output
      ? (proposePart.output as PlanProposal)
      : null;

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

  // While this (last) reply is still streaming and has produced no status, text or cards yet,
  // show the thinking card inside the bubble instead of a second placeholder bubble below it.
  const hasText = message.parts.some(isTextPart);
  const showThinkingPlaceholder = Boolean(isLastAssistant && pending && !lastStatus && !hasText && candidates.length === 0);

  return (
    <AssistantShell timeStr={timeStr}>
      {showSlots && activeSlots && (
        <Enter>
          <SlotChips slots={activeSlots} />
        </Enter>
      )}

      {message.parts.filter(isNoticePart).map((p, pIdx) => (
        <Enter key={pIdx}>
          <p className="text-xs text-muted">{t(p.data.key, p.data.params)}</p>
        </Enter>
      ))}

      {lastStatus ? (
        <Enter>
          <ThinkingCard status={lastStatus} checklist={checklist} />
        </Enter>
      ) : showThinkingPlaceholder ? (
        <Enter>
          <ThinkingCard status={{ phase: "thinking" }} pending />
        </Enter>
      ) : null}

      {message.parts.filter(isTextPart).map((p, pIdx) => (
        <Enter key={pIdx}>
          <p className="text-sm text-ink whitespace-pre-wrap">{p.text}</p>
        </Enter>
      ))}

      {msgProposal?.status === "not_found" && (
        <Enter>
          <div className="space-y-2 rounded-control border border-hairline bg-canvas p-4 text-ink">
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
        </Enter>
      )}

      {candidates.length > 0 && (
        <div className="space-y-3 pt-1">
          <p className="text-sm font-medium text-ink">{t("results.intro")}</p>
          <motion.div
            variants={CANDIDATE_STAGGER}
            initial={reduced ? false : "hidden"}
            animate="visible"
            className="space-y-3"
          >
            {candidates.map((cand) => {
              const resolvedTrain = trains?.[cand.trainNumber] ?? allSearchTrains.find((tr) => tr.trainNumber === cand.trainNumber);
              if (!resolvedTrain) return null;
              const currentClass = classChoice?.[resolvedTrain.trainNumber] ?? cand.classCode;
              return (
                <motion.div key={cand.resultId || resolvedTrain.trainNumber} variants={cardEnter}>
                  <TrainCard
                    train={resolvedTrain}
                    classCode={cand.classCode}
                    selectedClass={currentClass}
                    role={cand.role}
                    reasons={cand.reasons?.map((r) => r.text)}
                    warnings={cand.warnings}
                    passengers={effectivePassengers}
                    onPickClass={(code) => onPickClass?.(resolvedTrain.trainNumber, code)}
                    onBook={() => onBook?.(resolvedTrain.trainNumber, currentClass)}
                    onBackup={() => onBackup?.(resolvedTrain.trainNumber, currentClass)}
                  />
                </motion.div>
              );
            })}
          </motion.div>

          {remainingTrains.length > 0 && (
            <div className="space-y-3 pt-1">
              <Button
                tone="secondary"
                size="sm"
                type="button"
                onClick={() => setShowMore(!showMore)}
              >
                {showMore
                  ? t("card.showLess")
                  : remainingTrains.length === 1
                    ? t("card.showMoreOne")
                    : t("card.showMore", { count: remainingTrains.length })}
              </Button>

              <AnimatePresence initial={false}>
                {showMore && (
                  <motion.div
                    variants={cardEnter}
                    initial="hidden"
                    animate="visible"
                    exit="hidden"
                    className="space-y-3 pt-1"
                  >
                    {remainingTrains.map((train) => {
                      const currentClass = classChoice?.[train.trainNumber] ?? train.classes[0]?.code ?? "SL";
                      return (
                        <TrainCard
                          key={train.trainNumber}
                          train={train}
                          classCode={train.classes[0]?.code ?? "SL"}
                          selectedClass={currentClass}
                          role="backup"
                          passengers={effectivePassengers}
                          onPickClass={(code) => onPickClass?.(train.trainNumber, code)}
                          onBook={() => onBook?.(train.trainNumber, currentClass)}
                          onBackup={() => onBackup?.(train.trainNumber, currentClass)}
                        />
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      )}

      {isLastAssistant && !pending && suggestions && suggestions.length > 0 && (
        <Enter className="pt-2">
          <QuickReplies items={suggestions} onPick={(text) => onQuickReply?.(text)} />
        </Enter>
      )}
    </AssistantShell>
  );
}

interface MessageItemProps {
  message: PlannerUIMessage;
  isLastAssistant: boolean;
  slots?: Slots;
  passengers?: number;
  showSlots: boolean;
  trains?: Record<string, TrainResult>;
  proposal?: PlanProposal | null;
  classChoice?: Record<string, string>;
  onPickClass?: (trainNumber: string, classCode: string) => void;
  onBook?: (trainNumber: string, classCode: string) => void;
  onBackup?: (trainNumber: string, classCode: string) => void;
  onQuickReply?: (text: string) => void;
  pending?: boolean;
}

function MessageItem({
  message,
  isLastAssistant,
  slots,
  passengers,
  showSlots,
  trains,
  proposal,
  classChoice,
  onPickClass,
  onBook,
  onBackup,
  onQuickReply,
  pending,
}: MessageItemProps) {
  const enter = useEnter(messageEnter);
  const timeStr = formatKolkataTime(message.metadata?.at);

  if (message.role === "user") {
    return (
      <motion.li {...enter} className="flex justify-end">
        <div className="max-w-[85%] space-y-1 rounded-card rounded-br-control bg-rail px-4 py-3 text-chrome">
          {message.parts.filter(isTextPart).map((p, pIdx) => (
            <p key={pIdx} className="text-sm whitespace-pre-wrap">{p.text}</p>
          ))}
          {timeStr && (
            <div className="text-right text-[10px] text-chrome-muted tabular-nums pt-0.5">
              {timeStr}
            </div>
          )}
        </div>
      </motion.li>
    );
  }

  return (
    <motion.li {...enter} className="flex justify-start">
      <AssistantBubble
        message={message}
        isLastAssistant={isLastAssistant}
        slots={slots}
        passengers={passengers}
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
    </motion.li>
  );
}

function PendingItem() {
  const enter = useEnter(messageEnter);
  return (
    <motion.li {...enter} className="flex justify-start">
      <AssistantShell>
        <ThinkingCard status={{ phase: "thinking" }} pending={true} />
      </AssistantShell>
    </motion.li>
  );
}

export function ChatThread({
  messages,
  slots,
  passengers,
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

  // The placeholder bubble only bridges the gap before the assistant message exists; once it
  // is streaming, the bubble itself shows the thinking card (see AssistantBubble).
  const lastMsg = displayMessages[displayMessages.length - 1];
  const showPendingPlaceholder = pending && lastMsg?.role !== "assistant";

  return (
    <div className="space-y-4">
      <div className="flex justify-center my-1">
        <span className="rounded-full border border-hairline bg-surface px-3 py-1 text-xs font-medium text-muted shadow-xs">
          {t("thread.today")}
        </span>
      </div>

      <ol aria-live="polite" className="space-y-4">
        {displayMessages.map((message, idx) => {
          const showSlots = displayMessages.slice(0, idx + 1).some((m) => m.parts.some(isSlotsPart));

          return (
            <MessageItem
              key={message.id ?? idx}
              message={message}
              isLastAssistant={idx === lastAssistantIdx}
              slots={slots}
              passengers={passengers ?? slots?.passengers}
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
          );
        })}

        {showPendingPlaceholder && <PendingItem />}
      </ol>
    </div>
  );
}
