"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { PlannerScreen } from "./PlannerScreen";
import { isSlotsPart, type PlannerUIMessage } from "@/agent/stream-parts";
import type { Candidate, PlanProposal, Slots, TrainResult } from "@/agent/schemas";
import { useAuthStore } from "@/lib/auth-store";
import { createSavedPlan, type PlanCreateRequest } from "@/lib/contract";
import { useLanguageStore, type Language } from "@/lib/language";
import { usePlansStore } from "@/lib/plans";
import { useBookingStore, usePendingIntentResume } from "@/lib/store";
import { savedPassengers } from "@/fixtures/trains";

export interface LivePlannerHostProps {
  sessionId: string;
  language: Language;
  initialEpoch: number;
  /** Dev/demo clock override, same semantics as `?now=` elsewhere; forwarded to the chat route. */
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

/**
 * Custom fetch for the chat transport: the server error envelope is
 * `{message, recovery, retryAfter?}` on 404/429/503, but `HttpChatTransport`
 * only ever surfaces `error.message` (the HTTP status itself is dropped). We
 * intercept a non-ok response here and re-throw with the whole envelope
 * (status included) JSON-encoded as the Error message, so the component can
 * parse it back out of `useChat().error`.
 */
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
    // Not our JSON envelope (e.g. a network failure) — fall through to a generic one.
  }
  return { status: 500, message: error.message || "The planner could not respond.", recovery: "Try again in a moment." };
}

/** "Tomorrow" chip + `date.iso`, computed locally before the first `data-slots` part arrives. */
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

/** Walks every message/part once per render: last `data-slots`, last `tool-propose_plan` output, and every `tool-search_trains` output merged into a lookup map. */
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

/** When the person picked a backup ("Use this plan" on a non-primary card), reorders so PlanPanel treats it as the primary. */
function withSelectedPrimary(proposal: PlanProposal, selected: Selected | null): PlanProposal {
  if (!selected) return proposal;
  const idx = proposal.candidates.findIndex(
    (c) => c.trainNumber === selected.trainNumber && c.classCode === selected.classCode,
  );
  if (idx === -1 || proposal.candidates[idx].role === "primary") return proposal;
  const candidates: Candidate[] = proposal.candidates.map((c, i) => {
    if (i === idx) return { ...c, role: "primary" };
    if (c.role === "primary") return { ...c, role: "backup" };
    return c;
  });
  return { ...proposal, candidates };
}

const FALLBACK_ORDER = ["same-train-class", "other-train", "waitlist"] as const;

export function LivePlannerHost({ sessionId, language, initialEpoch, now, initialQuery }: LivePlannerHostProps) {
  const router = useRouter();

  // Language pill state drives i18n everywhere; the planner session sets it
  // implicitly (`explicit: false`) so the pill can still auto-detect later.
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

  // Fire the landing page's first prompt exactly once, as soon as this host
  // mounts with an empty thread.
  const sentInitialRef = useRef(false);
  useEffect(() => {
    if (sentInitialRef.current || !initialQuery || messages.length > 0) return;
    sentInitialRef.current = true;
    void sendMessage({ text: initialQuery });
  }, [initialQuery, messages.length, sendMessage]);

  const [selected, setSelected] = useState<Selected | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<PlannerError | null>(null);

  const { slots: derivedSlots, proposal: derivedProposal, trains } = deriveFromMessages(messages);
  const slots: Slots =
    derivedSlots ?? {
      date: tomorrowDateSlot(now, initialEpoch),
      passengers: 1,
      quota: "TQ",
      missing: ["from", "to", "classCode"],
    };
  const proposal = derivedProposal ? withSelectedPrimary(derivedProposal, selected) : null;

  const pending = status === "submitted" || status === "streaming";
  // A save/arm failure is the most recent thing the person did, so it wins
  // over a stale chat-turn error until they try something else.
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
      router.push(`/race/${saved.id}`);
    } catch (err) {
      const candidate = err as Partial<PlannerError> & { message?: string };
      // A raw browser fetch failure (offline, DNS, a CORS preflight rejection) is a
      // TypeError with an unhelpful message ("Failed to fetch") — show the friendly
      // fallback instead; a real backend envelope's `.message` is always more useful.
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

  // Sign-in may happen mid-flow (Save & arm while signed out): register the
  // resume so LoginMenu can hand the parked intent back once it succeeds.
  usePendingIntentResume((intent) => {
    if (intent.action !== "save-plan") return;
    void performSave(intent.trainId, intent.classCode, intent.date);
  });

  const handleSaveArm = () => {
    const primary = proposal?.candidates.find((c) => c.role === "primary");
    if (!primary) return;
    if (useAuthStore.getState().status !== "warm") {
      useBookingStore.getState().setIntent({
        action: "save-plan",
        trainId: primary.trainNumber,
        classCode: primary.classCode,
        date: primary.date,
      });
      useBookingStore.getState().openLoginMenu();
      return;
    }
    void performSave(primary.trainNumber, primary.classCode, primary.date);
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
      saving={saving}
      onSend={(text) => {
        void sendMessage({ text });
      }}
      onQuickReply={(text) => {
        void sendMessage({ text });
      }}
      onSearch={() => {
        void sendMessage({ text: "Search" }, { body: { confirm: true } });
      }}
      onChangeSlots={() => {
        // No dedicated slot editor yet — just return focus to the composer.
        document.querySelector<HTMLTextAreaElement>("textarea")?.focus();
      }}
      onUsePlan={(trainNumber, classCode) => setSelected({ trainNumber, classCode })}
      onSaveArm={handleSaveArm}
    />
  );
}
