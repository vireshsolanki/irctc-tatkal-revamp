"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { PlannerScreen } from "./PlannerScreen";
import { isSlotsPart, type PlannerUIMessage } from "@/agent/stream-parts";
import type { Candidate, ClassCode, PlanProposal, Slots, TrainResult } from "@/agent/schemas";
import { useAuthStore } from "@/lib/auth-store";
import { createSavedPlan, type PlanCreateRequest } from "@/lib/contract";
import { useLanguageStore, type Language } from "@/lib/language";
import { usePlansStore } from "@/lib/plans";
import { useBookingStore, usePendingIntentResume } from "@/lib/store";
import { savedPassengers } from "@/fixtures/trains";
import { useT } from "@/i18n/use-t";
import { raceHref } from "@/lib/tatkal";

export interface LivePlannerHostProps {
  sessionId: string;
  language: Language;
  initialEpoch: number;
  now?: string;
  initialQuery?: string;
}

interface PlannerError {
  status: number;
  message: string;
  recovery: string;
  retryAfter?: number;
}

type Selected = { trainNumber: string; classCode: string };

const chatFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { message?: string; recovery?: string; retryAfter?: number }
      | null;
    throw new Error(
      JSON.stringify({
        status: response.status,
        message: body?.message ?? "The planner could not respond.",
        recovery: body?.recovery ?? "Try again in a moment.",
        retryAfter: body?.retryAfter,
      }),
    );
  }
  return response;
};

function parseChatError(error: Error | undefined): PlannerError | null {
  if (!error) return null;
  try {
    const parsed = JSON.parse(error.message) as Partial<PlannerError>;
    if (parsed && typeof parsed.message === "string") {
      return {
        status: typeof parsed.status === "number" ? parsed.status : 500,
        message: parsed.message,
        recovery: typeof parsed.recovery === "string" ? parsed.recovery : "Try again in a moment.",
        retryAfter: typeof parsed.retryAfter === "number" ? parsed.retryAfter : undefined,
      };
    }
  } catch {
    // generic fallback
  }
  return { status: 500, message: error.message || "The planner could not respond.", recovery: "Try again in a moment." };
}

function tomorrowDateSlot(now: string | undefined, initialEpoch: number): Slots["date"] {
  const parsed = now ? Date.parse(now) : Number.NaN;
  const base = Number.isNaN(parsed) ? initialEpoch : parsed;
  const tomorrow = new Date(base + 86_400_000);
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(tomorrow);
  const label = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  })
    .format(tomorrow)
    .replace(/,/g, "");
  return { iso, label: `Tomorrow · ${label}`, locked: true };
}

interface DerivedPlannerState {
  slots: Slots | undefined;
  proposal: PlanProposal | null;
  trains: Record<string, TrainResult>;
}

function deriveFromMessages(messages: PlannerUIMessage[]): DerivedPlannerState {
  let slots: Slots | undefined;
  let proposal: PlanProposal | null = null;
  const trains: Record<string, TrainResult> = {};

  for (const message of messages) {
    for (const part of message.parts) {
      if (isSlotsPart(part)) {
        slots = part.data;
        continue;
      }
      if (part.type === "tool-search_trains" && part.state === "output-available") {
        for (const train of part.output) {
          trains[train.trainNumber] = train;
          trains[train.resultId] = train;
        }
        continue;
      }
      if (part.type === "tool-propose_plan" && part.state === "output-available") {
        proposal = part.output;
      }
    }
  }

  return { slots, proposal, trains };
}

function withSelectedPrimary(proposal: PlanProposal, selected: Selected | null): PlanProposal {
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

const FALLBACK_ORDER = ["same-train-class", "other-train", "waitlist"] as const;

export function LivePlannerHost({ sessionId, language, initialEpoch, now, initialQuery }: LivePlannerHostProps) {
  const router = useRouter();
  const t = useT();

  useEffect(() => {
    useLanguageStore.getState().setLanguage(language, false);
  }, [language]);

  const { messages, sendMessage, status, error: chatErrorRaw } = useChat<PlannerUIMessage>({
    id: sessionId,
    transport: new DefaultChatTransport<PlannerUIMessage>({
      api: "/api/agent/chat",
      fetch: chatFetch,
      prepareSendMessagesRequest: ({ messages: requestMessages, body }) => ({
        body: { sessionId, language, now, ...body, messages: requestMessages },
      }),
    }),
  });

  const sentInitialRef = useRef(false);
  useEffect(() => {
    if (sentInitialRef.current || !initialQuery || messages.length > 0) return;
    sentInitialRef.current = true;
    void sendMessage({ text: initialQuery });
  }, [initialQuery, messages.length, sendMessage]);

  const [selected, setSelected] = useState<Selected | null>(null);
  const [classChoice, setClassChoice] = useState<Record<string, ClassCode>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<PlannerError | null>(null);

  const { slots: derivedSlots, proposal: derivedProposal, trains } = deriveFromMessages(messages);
  const slots: Slots =
    derivedSlots ?? {
      date: tomorrowDateSlot(now, initialEpoch),
      passengers: 1,
      quota: "TQ",
      missing: ["from", "to"],
    };
  const proposal = derivedProposal ? withSelectedPrimary(derivedProposal, selected) : null;

  const pending = status === "submitted" || status === "streaming";
  const error = saveError ?? parseChatError(chatErrorRaw);

  async function performSave(trainNumber: string, classCode: string, date: string) {
    setSaving(true);
    setSaveError(null);
    try {
      const passengerIds = savedPassengers.slice(0, slots.passengers).map((p) => p.id);
      const classInfo = trains[trainNumber]?.classes.find((c) => c.code === classCode);
      const farePerPassenger = (classInfo?.fare ?? 0) + (classInfo?.tatkalCharge ?? 0);
      const request: PlanCreateRequest = {
        trainId: trainNumber,
        classCode,
        date,
        fromCode: slots.from?.code ?? "",
        toCode: slots.to?.code ?? "",
        passengerIds,
        paymentMethodId: "railwallet-primary",
        farePerPassenger,
        fallbackOrder: [...FALLBACK_ORDER],
        origin: { sessionId, language },
      };
      const idempotencyKey = `${sessionId}:${trainNumber}:${classCode}:${date}`;
      const saved = await createSavedPlan(request, idempotencyKey);
      usePlansStore.getState().createPlan({
        id: saved.id,
        trainId: trainNumber,
        classCode,
        date,
        passengerIds,
        paymentMethodId: "railwallet-primary",
        farePerPassenger,
        fallbackOrder: [...FALLBACK_ORDER],
      });
      router.push(raceHref(saved.id));
    } catch (err) {
      const candidate = err as Partial<PlannerError> & { message?: string };
      if (candidate.status === 401) {
        useAuthStore.getState().markExpired();
        useBookingStore.getState().setIntent({ action: "save-plan", trainId: trainNumber, classCode, date });
        useBookingStore.getState().openLoginMenu();
        return;
      }
      const isNetworkFailure = err instanceof TypeError;
      setSaveError({
        status: candidate.status ?? 500,
        message: isNetworkFailure ? "This plan could not be saved." : (candidate.message ?? "This plan could not be saved."),
        recovery: candidate.recovery ?? "Try again in a moment.",
        retryAfter: candidate.retryAfter,
      });
    } finally {
      setSaving(false);
    }
  }

  usePendingIntentResume((intent) => {
    if (intent.action !== "save-plan") return;
    void performSave(intent.trainId, intent.classCode, intent.date);
  });

  const handlePickClass = (trainNumber: string, code: string) => {
    setClassChoice((prev) => ({ ...prev, [trainNumber]: code as ClassCode }));
    if (selected?.trainNumber === trainNumber) {
      setSelected((prev) => (prev ? { ...prev, classCode: code } : null));
    }
  };

  const handleBook = (trainNumber: string, code: string) => {
    setSelected({ trainNumber, classCode: code });
    const candidate = proposal?.candidates.find((c) => c.trainNumber === trainNumber);
    const date = candidate?.date ?? slots.date.iso;

    if (useAuthStore.getState().status !== "warm") {
      useBookingStore.getState().setIntent({
        action: "save-plan",
        trainId: trainNumber,
        classCode: code,
        date,
      });
      useBookingStore.getState().openLoginMenu();
      return;
    }
    void performSave(trainNumber, code, date);
  };

  const handleSaveArm = () => {
    const primary = proposal?.candidates.find((c) => c.role === "primary");
    if (!primary) return;
    const classCode = classChoice[primary.trainNumber] ?? primary.classCode;
    handleBook(primary.trainNumber, classCode);
  };

  const [greetingEpoch] = useState(() => initialEpoch || Date.now());

  const leadingMessages: PlannerUIMessage[] | undefined =
    messages.length === 0
      ? initialQuery
        ? [
            {
              id: "msg_initial_local",
              role: "user",
              metadata: {
                language,
                sessionId,
                at: greetingEpoch,
              },
              parts: [{ type: "text", text: initialQuery, state: "done" }],
            },
          ]
        : [
          {
            id: "msg_greeting_local",
            role: "assistant",
            metadata: {
              language,
              sessionId,
              at: greetingEpoch,
            },
            parts: [
              {
                type: "text",
                text: t("greeting.text"),
                state: "done",
              },
              {
                type: "data-suggestions",
                id: "sug_greet",
                data: {
                  items: [t("suggest.greet.1"), t("suggest.greet.2"), t("suggest.greet.3")],
                },
              },
            ],
          },
        ]
      : undefined;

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
      pending={pending || (Boolean(initialQuery) && messages.length === 0)}
      error={error}
      saving={saving}
      leadingMessages={leadingMessages}
      onSend={(text) => {
        void sendMessage({ text });
      }}
      onQuickReply={(text) => {
        void sendMessage({ text });
      }}
      onPickClass={handlePickClass}
      onBook={handleBook}
      onBackup={(trainNumber, classCode) => {
        setSelected({ trainNumber, classCode });
      }}
      onSaveArm={handleSaveArm}
    />
  );
}
