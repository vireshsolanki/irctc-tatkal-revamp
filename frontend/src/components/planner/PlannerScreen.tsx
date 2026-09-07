"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MicButton } from "../MicButton";
import { PromptBox } from "../PromptBox";
import { AppHeader } from "../brand/AppHeader";
import { ChatThread } from "./ChatThread";
import { PlanPanel } from "./PlanPanel";
import { TravellerCard } from "./TravellerCard";
import { PlanSheet } from "./PlanSheet";
import { PlannerLayout } from "./PlannerLayout";
import { useT } from "@/i18n/use-t";
import { cardEnter } from "@/lib/motion";
import { useEnter } from "@/lib/use-enter";
import { useServerClock } from "@/lib/session";
import { raceHref } from "@/lib/tatkal";
import type { Language } from "@/lib/language";
import type { PlanProposal, Slots, TrainResult } from "@/agent/schemas";
import type { PlannerUIMessage } from "@/agent/stream-parts";

export interface PlannerScreenProps {
  sessionId: string;
  language: Language;
  initialEpoch: number;
  messages: PlannerUIMessage[];
  slots: Slots;
  proposal: PlanProposal | null;
  trains: Record<string, TrainResult>;
  classChoice?: Record<string, string>;
  pending?: boolean;
  error?: { status: number; message: string; recovery: string; retryAfter?: number } | null;
  saving?: boolean;
  savedPlanId?: string;
  leadingMessages?: PlannerUIMessage[];
  onSend: (text: string) => void;
  onQuickReply?: (text: string) => void;
  onPickClass?: (trainNumber: string, classCode: string) => void;
  onBook?: (trainNumber: string, classCode: string) => void;
  onBackup?: (trainNumber: string, classCode: string) => void;
  onSaveArm?: () => void;
}

export function PlannerScreen({
  language,
  initialEpoch,
  messages,
  slots,
  proposal,
  trains,
  classChoice,
  pending = false,
  error,
  saving,
  savedPlanId,
  leadingMessages,
  onSend,
  onQuickReply,
  onPickClass,
  onBook,
  onBackup,
  onSaveArm,
}: PlannerScreenProps) {
  const t = useT();
  const nowEpoch = useServerClock(initialEpoch);
  const [value, setValue] = useState("");
  const voiceBase = useRef("");
  const [retryCountdown, setRetryCountdown] = useState<number>(error?.retryAfter ?? 60);
  const [planSheetOpen, setPlanSheetOpen] = useState(false);
  const savedPlanEnter = useEnter(cardEnter);

  useEffect(() => {
    if (error?.status !== 429) return;
    const interval = setInterval(() => setRetryCountdown((prev) => (prev > 0 ? prev - 1 : 0)), 1000);
    return () => clearInterval(interval);
  }, [error?.status]);

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setValue("");
    onSend(trimmed);
  };

  function applyVoiceText(text: string, clearBase = false) {
    const base = voiceBase.current;
    setValue(base ? `${base} ${text}` : text);
    if (clearBase) voiceBase.current = "";
  }

  const quickUrl = `/plan/new?from=${slots.from?.code ?? ""}&to=${slots.to?.code ?? ""}&classCode=${slots.classCode ?? ""}&pax=${slots.passengers}&quota=GN`;
  const tagDate = (slots.date?.label ?? "Tomorrow").replace(/^Tomorrow\s*·\s*/i, "");
  const primary = proposal?.candidates.find((candidate) => candidate.role === "primary");
  const primaryTrain = primary ? trains[primary.trainNumber] : undefined;
  const primaryClass = primary ? classChoice?.[primary.trainNumber] ?? primary.classCode : undefined;
  const planContent = (
    <div className="space-y-4">
      <TravellerCard passengerCount={slots.passengers} />
      <PlanPanel
        proposal={proposal}
        trains={trains}
        slots={slots}
        aadhaarVerified
        walletOk
        saving={saving}
        disabled={!proposal || proposal.status !== "found"}
        onSaveArm={onSaveArm}
      />
      {savedPlanId && (
        <motion.div
          {...savedPlanEnter}
          className="flex min-h-11 items-center justify-between gap-3 rounded-card border border-hairline bg-surface p-4 text-sm text-ink shadow-level-1"
        >
          <span>{t("planner.saved")}</span>
          <Link
            href={raceHref(savedPlanId)}
            className="inline-flex min-h-9 items-center rounded-control border border-hairline bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-canvas"
          >
            {t("planner.openRace")}
          </Link>
        </motion.div>
      )}
    </div>
  );
  const planSummary = (
    <>
      <button
        type="button"
        onClick={() => setPlanSheetOpen(true)}
        className="flex min-h-11 w-full items-center justify-between rounded-card border border-hairline bg-surface px-4 text-left text-sm text-ink shadow-level-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron"
      >
        <span className="min-w-0 truncate">
          <span className="font-semibold">{t("planner.yourPlan")}</span>
          <span className="ml-2 text-muted">
            {primary ? `${primaryTrain?.name ?? primary.trainNumber} · ${primaryClass}` : t("planner.noPlanYet")}
          </span>
        </span>
        <ChevronUp size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <PlanSheet open={planSheetOpen} onClose={() => setPlanSheetOpen(false)} title={t("planner.yourPlan")}>
        {planContent}
      </PlanSheet>
    </>
  );
  const followKey = `${messages.length}:${messages[messages.length - 1]?.parts.length ?? 0}:${pending ? 1 : 0}`;

  return (
    <PlannerLayout
      header={<AppHeader epoch={nowEpoch} backHref="/" backLabel={t("planner.back")} subtitle={t("planner.subtitle")} showLanguage />}
      thread={
        <div className="space-y-4">
          {error?.status === 429 && (
            <div role="alert" className="rounded-card border border-caution/30 bg-surface p-4 text-sm text-caution shadow-level-1">
              <p>{error.message} {t("common.retry")} ({retryCountdown}s)</p>
            </div>
          )}
          {error?.status === 503 && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-held/30 bg-surface p-4 text-sm text-held shadow-level-1">
              <span>{error.message}</span>
              <Link href={quickUrl} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                {t("errors.quickMode")}
              </Link>
            </div>
          )}
          {error && error.status !== 429 && error.status !== 503 && (
            <div role="alert" className="rounded-card border border-held/30 bg-surface p-4 text-sm text-held shadow-level-1">
              <p>{error.message} {error.recovery}</p>
            </div>
          )}
          <ChatThread
            messages={messages}
            slots={slots}
            passengers={slots.passengers}
            trains={trains}
            proposal={proposal}
            classChoice={classChoice}
            onPickClass={onPickClass}
            onBook={onBook}
            onBackup={onBackup}
            onQuickReply={onQuickReply ?? onSend}
            pending={pending}
            leadingMessages={leadingMessages}
          />
        </div>
      }
      composer={
        <PromptBox
          value={value}
          onChange={setValue}
          onSubmit={handleSubmit}
          placeholder={t("landing.placeholder")}
          tag={t("landing.tag.tatkalTomorrow", { date: tagDate })}
          disabled={pending}
        >
          <MicButton
            language={language}
            disabled={pending}
            onListeningChange={(listening) => { if (listening) voiceBase.current = value; }}
            onInterim={(text) => applyVoiceText(text)}
            onTranscript={(text) => applyVoiceText(text, true)}
          />
        </PromptBox>
      }
      plan={planContent}
      planSummary={planSummary}
      followKey={followKey}
    />
  );
}
