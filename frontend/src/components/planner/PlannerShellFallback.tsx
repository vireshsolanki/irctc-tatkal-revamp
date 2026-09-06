"use client";

import { AppHeader } from "../brand/AppHeader";
import { PromptBox } from "../PromptBox";
import { ChevronUp } from "lucide-react";
import { AssistantShell } from "./ChatThread";
import { ThinkingCard } from "./ThinkingCard";
import { PlannerLayout } from "./PlannerLayout";

export interface PlannerShellFallbackProps {
  initialEpoch: number;
  query?: string;
  subtitle: string;
  labels: {
    today: string;
    back: string;
    yourPlan: string;
    noPlanYet: string;
    placeholder: string;
  };
}

export function PlannerShellFallback({ initialEpoch, query, subtitle, labels }: PlannerShellFallbackProps) {
  return (
    <PlannerLayout
      header={<AppHeader epoch={initialEpoch} backHref="/" backLabel={labels.back} subtitle={subtitle} showLanguage />}
      thread={
        <div className="space-y-4">
          <div className="flex justify-center my-1">
            <span className="rounded-full border border-hairline bg-surface px-3 py-1 text-xs font-medium text-muted shadow-level-1">{labels.today}</span>
          </div>
          {query && (
            <div className="flex justify-end">
              <div className="max-w-[85%] space-y-1 rounded-card rounded-br-control bg-rail px-4 py-3 text-chrome">
                <p className="text-sm whitespace-pre-wrap">{query}</p>
              </div>
            </div>
          )}
          <div className="flex justify-start">
            <AssistantShell>
              <ThinkingCard status={{ phase: "thinking" }} pending />
            </AssistantShell>
          </div>
        </div>
      }
      plan={null}
      planSummary={
        <button
          type="button"
          disabled
          className="flex min-h-11 w-full items-center justify-between rounded-card border border-hairline bg-surface px-4 text-left text-sm text-ink shadow-level-1 disabled:cursor-not-allowed disabled:opacity-70"
        >
          <span><span className="font-semibold">{labels.yourPlan}</span><span className="ml-2 text-muted">{labels.noPlanYet}</span></span>
          <ChevronUp size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      }
      composer={
        <PromptBox
          value=""
          onChange={() => undefined}
          onSubmit={() => undefined}
          placeholder={labels.placeholder}
          disabled
        />
      }
      followKey="fallback"
    />
  );
}
