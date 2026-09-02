"use client";

import { useEffect, useState } from "react";
import { PlannerScreen } from "./PlannerScreen";
import {
  fixtureError,
  fixtureMessages,
  fixtureSavedPlan,
  plannerTrains,
  proposals,
  slotsFor,
  type FixtureScenario,
} from "@/fixtures/agent";
import { useLanguageStore, type Language } from "@/lib/language";
import type { PlannerUIMessage } from "@/agent/stream-parts";

export interface FixturePlannerHostProps {
  sessionId: string;
  scenario: FixtureScenario;
  language: Language;
  initialEpoch: number;
  initialQuery?: string;
}

export function FixturePlannerHost({
  sessionId,
  scenario,
  language,
  initialEpoch,
  initialQuery,
}: FixturePlannerHostProps) {
  useEffect(() => {
    useLanguageStore.getState().setLanguage(language, false);
  }, [language]);

  const [messages, setMessages] = useState<PlannerUIMessage[]>(() => {
    if (initialQuery && scenario === "idle") {
      return [
        {
          id: "u1",
          role: "user",
          metadata: { language, sessionId },
          parts: [{ type: "text", text: initialQuery, state: "done" }],
        },
      ];
    }
    return fixtureMessages(scenario, language);
  });

  const slots = slotsFor(scenario);
  const proposal = proposals[scenario] ?? null;
  const trains = plannerTrains;
  const pending = scenario === "searching";
  const error = fixtureError(scenario);
  const savedPlanId = scenario === "saved" ? fixtureSavedPlan.id : undefined;

  const handleSend = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `u${prev.length + 1}`,
        role: "user",
        metadata: { language, sessionId },
        parts: [{ type: "text", text: trimmed, state: "done" }],
      },
    ]);
  };

  const handleQuickReply = (text: string) => {
    handleSend(text);
  };

  return (
    <PlannerScreen
      sessionId={sessionId}
      language={language}
      initialEpoch={initialEpoch}
      messages={messages}
      slots={slots}
      proposal={proposal}
      trains={trains}
      pending={pending}
      error={error}
      savedPlanId={savedPlanId}
      onSend={handleSend}
      onQuickReply={handleQuickReply}
      onSearch={() => {}}
      onChangeSlots={() => {}}
      onUsePlan={() => {}}
      onBackup={() => {}}
      onSaveArm={() => {}}
    />
  );
}
