"use client";

import { AppHeader } from "../brand/AppHeader";
import { PromptBox } from "../PromptBox";
import { ChevronUp } from "lucide-react";
import { ThinkingCard } from "./ThinkingCard";
import { PlannerLayout } from "./PlannerLayout";

export interface PlannerShellFallbackProps {
  initialEpoch: number;
  query?: string;
  subtitle: string;
}

export function PlannerShellFallback({ initialEpoch, query, subtitle }: PlannerShellFallbackProps) {
  return (
    <PlannerLayout
      header={<AppHeader epoch={initialEpoch} backHref="/" backLabel="Home" subtitle={subtitle} showLanguage />}
      thread={
        <div className="space-y-4">
          <div className="flex justify-center my-1">
            <span className="rounded-full border border-hairline bg-surface px-3 py-1 text-xs font-medium text-muted shadow-level-1">Today</span>
          </div>
          {query && (
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-card rounded-br-control bg-rail px-4 py-3 text-chrome">
                <p className="text-sm whitespace-pre-wrap">{query}</p>
              </div>
            </div>
          )}
          <div className="flex justify-start">
            <div className="w-full max-w-full rounded-card border border-hairline bg-surface p-5 text-ink shadow-level-1 sm:max-w-[92%]">
              <ThinkingCard status={{ phase: "thinking" }} pending />
            </div>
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
          <span><span className="font-semibold">Your plan</span><span className="ml-2 text-muted">No train picked yet</span></span>
          <ChevronUp size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      }
      composer={
        <PromptBox
          value=""
          onChange={() => undefined}
          onSubmit={() => undefined}
          placeholder="Tell me where you’re going tomorrow"
          disabled
        />
      }
      followKey="fallback"
    />
  );
}
