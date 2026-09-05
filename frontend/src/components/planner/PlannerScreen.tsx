"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Clock } from "../Clock";
import { LanguagePill } from "../LanguagePill";
import { LoginMenu } from "../LoginMenu";
import { MicButton } from "../MicButton";
import { PromptBox } from "../PromptBox";
import { ChatThread } from "./ChatThread";
import { PlanPanel } from "./PlanPanel";
import { PlannerLayout } from "./PlannerLayout";
import { useT } from "@/i18n/use-t";
import { useServerClock } from "@/lib/session";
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
  const [retryCountdown, setRetryCountdown] = useState<number>(error?.retryAfter ?? 60);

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

  const quickUrl = `/plan/new?from=${slots.from?.code ?? ""}&to=${slots.to?.code ?? ""}&classCode=${slots.classCode ?? ""}&pax=${slots.passengers}&quota=GN`;
  const tagDate = (slots.date?.label ?? "Tomorrow").replace(/^Tomorrow\s*·\s*/i, "");

  return (
    <PlannerLayout
      header={
        <header className="shrink-0 bg-rail text-chrome">
          <div className="mx-auto flex max-w-6xl flex-nowrap items-center justify-between gap-1.5 px-2.5 py-2.5 sm:gap-4 sm:px-6 sm:py-5 lg:px-8">
            <div className="min-w-0 shrink truncate">
              <p className="text-sm font-bold tracking-wide truncate">
                Platform <span className="text-board">10</span>
              </p>
              <p className="hidden text-xs text-chrome-muted sm:block truncate">
                {t("planner.subtitle")}
              </p>
            </div>
            <div className="flex flex-nowrap items-center gap-1 sm:gap-2 shrink-0">
              <div className="hidden sm:block whitespace-nowrap shrink-0 sm:[&>time]:px-3 sm:[&>time]:py-2 sm:[&>time]:text-sm">
                <Clock epoch={nowEpoch} />
              </div>
              <time
                suppressHydrationWarning
                className="rounded-lg border border-chrome/50 px-1.5 py-1 font-mono text-[11px] tabular-nums text-chrome whitespace-nowrap shrink-0 sm:hidden"
              >
                {new Date(nowEpoch).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </time>
              <LanguagePill />
              <LoginMenu />
            </div>
          </div>
        </header>
      }
      thread={
        <div className="space-y-4">
          {error?.status === 429 && (
            <div role="alert" className="rounded-xl border border-caution/30 bg-surface p-4 text-sm text-caution">
              <p>{error.message} {t("common.retry")} ({retryCountdown}s)</p>
            </div>
          )}
          {error?.status === 503 && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-held/30 bg-surface p-4 text-sm text-held">
              <span>{error.message}</span>
              <Link href={quickUrl} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
                Open Quick mode
              </Link>
            </div>
          )}
          {error && error.status !== 429 && error.status !== 503 && (
            <div role="alert" className="rounded-xl border border-held/30 bg-surface p-4 text-sm text-held">
              <p>{error.message} {error.recovery}</p>
            </div>
          )}
          <ChatThread
            messages={messages}
            slots={slots}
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
        <div className="space-y-3">
          <PromptBox
            value={value}
            onChange={setValue}
            onSubmit={handleSubmit}
            placeholder={t("landing.placeholder")}
            tag={t("landing.tag.tatkalTomorrow", { date: tagDate })}
            disabled={pending}
          >
            <MicButton language={language} disabled={pending} onTranscript={(text) => setValue(text)} />
          </PromptBox>
        </div>
      }
      plan={
        <div className="space-y-4">
          <PlanPanel
            proposal={proposal}
            trains={trains}
            slots={slots}
            saving={saving}
            disabled={!proposal || proposal.status !== "found"}
            onSaveArm={onSaveArm}
          />
          {savedPlanId && (
            <div className="flex min-h-11 items-center justify-between rounded-xl border border-hairline bg-surface px-4 py-2 text-sm text-ink">
              <span>Plan saved.</span>
              <Link href={`/race/${savedPlanId}`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 hover:text-muted">
                Open the race screen
              </Link>
            </div>
          )}
        </div>
      }
    />
  );
}
