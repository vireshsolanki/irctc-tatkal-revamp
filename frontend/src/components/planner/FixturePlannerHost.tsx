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
import type { Candidate, ClassCode, PlanProposal } from "@/agent/schemas";

export interface FixturePlannerHostProps {
  sessionId: string;
  scenario: FixtureScenario;
  language: Language;
  initialEpoch: number;
  initialQuery?: string;
}

function withSelectedPrimary(proposal: PlanProposal, selected: { trainNumber: string; classCode: string } | null): PlanProposal {
  if (!selected) return proposal;
  const idx = proposal.candidates.findIndex((c) => c.trainNumber === selected.trainNumber);
  if (idx === -1) return proposal;
  const candidates: Candidate[] = proposal.candidates.map((c, i) => {
    if (i === idx) {
      return { ...c, role: "primary", classCode: (selected.classCode as ClassCode) || c.classCode };
    }
    if (c.role === "primary") {
      return { ...c, role: "backup" };
    }
    return c;
  });
  candidates.sort((a, b) => (a.role === "primary" ? -1 : b.role === "primary" ? 1 : 0));
  return { ...proposal, candidates };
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

  const [selected, setSelected] = useState<{ trainNumber: string; classCode: string } | null>(null);
  const [classChoice, setClassChoice] = useState<Record<string, string>>({});

  const slots = slotsFor(scenario);
  const baseProposal = proposals[scenario] ?? null;
  const proposal = baseProposal ? withSelectedPrimary(baseProposal, selected) : null;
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
        metadata: { language, sessionId, at: Date.now() },
        parts: [{ type: "text", text: trimmed, state: "done" }],
      },
    ]);
  };

  const handlePickClass = (trainNumber: string, code: string) => {
    setClassChoice((prev) => ({ ...prev, [trainNumber]: code }));
    if (selected?.trainNumber === trainNumber) {
      setSelected((prev) => (prev ? { ...prev, classCode: code } : null));
    }
  };

  const handleBook = (trainNumber: string, code: string) => {
    setSelected({ trainNumber, classCode: code });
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
      classChoice={classChoice}
      pending={pending}
      error={error}
      savedPlanId={savedPlanId}
      onSend={handleSend}
      onQuickReply={handleSend}
      onPickClass={handlePickClass}
      onBook={handleBook}
      onBackup={(trainNumber, classCode) => {
        setSelected({ trainNumber, classCode });
      }}
      onSaveArm={() => {
        const primary = proposal?.candidates.find((c) => c.role === "primary");
        if (primary) {
          const code = classChoice[primary.trainNumber] ?? primary.classCode;
          handleBook(primary.trainNumber, code);
        }
      }}
    />
  );
}
