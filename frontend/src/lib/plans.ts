"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/**
 * Scheduled booking "plans": everything the user pre-fills before the Tatkal
 * window opens. Kept separate from useBookingStore (arm credentials, last
 * booking) so the two slices have clean single owners. Persisted to
 * localStorage under its own key.
 */

export type PlanStatus = "scheduled" | "armed" | "booked" | "expired";
export type FallbackKind = "same-train-class" | "other-train" | "other-date" | "waitlist";

export const FALLBACK_ORDER_DEFAULT: FallbackKind[] = ["same-train-class", "other-train", "other-date", "waitlist"];

export interface BookingPlan {
  id: string;
  trainId: string;
  classCode: string;
  date: string;
  passengerIds: string[];
  paymentMethodId: string;
  farePerPassenger: number;
  fallbackOrder: FallbackKind[];
  status: PlanStatus;
  /** Set once the plan books (confirmed or waitlisted). */
  lastPnr?: string;
  /** If this plan was switched from a sold-out original, the class we came from. */
  switchedFrom?: string;
  createdAt: number;
}

export type PlanDraft = Pick<BookingPlan, "trainId" | "classCode" | "date" | "passengerIds" | "paymentMethodId" | "farePerPassenger"> &
  Partial<Pick<BookingPlan, "id" | "fallbackOrder" | "status" | "createdAt">>;

/** Deterministic demo plan: 22998 SURAT SUPERFAST · 2A · 2026-08-29 · Anita + Ravi. */
export const SEED_PLAN: BookingPlan = {
  id: "seed-22998-2a",
  trainId: "22998",
  classCode: "2A",
  date: "2026-08-29",
  passengerIds: ["anita", "ravi"],
  paymentMethodId: "railwallet-primary",
  farePerPassenger: 2565,
  fallbackOrder: FALLBACK_ORDER_DEFAULT,
  status: "scheduled",
  createdAt: Date.parse("2026-08-28T08:00:00+05:30"),
};

function newId(): string {
  try {
    return `plan-${crypto.randomUUID().slice(0, 8)}`;
  } catch {
    return `plan-${Math.floor(Date.now() % 1_000_000).toString(36)}`;
  }
}

interface PlansState {
  plans: BookingPlan[];
  createPlan: (draft: PlanDraft) => BookingPlan;
  updatePlan: (id: string, patch: Partial<BookingPlan>) => void;
  removePlan: (id: string) => void;
  markBooked: (id: string, pnr: string) => void;
  /** Add the demo seed plan when the list is empty, or when `force` (e.g. ?demo=1). */
  hydrateSeed: (force?: boolean) => void;
}

export const usePlansStore = create<PlansState>()(persist((set, get) => ({
  plans: [],
  createPlan: (draft) => {
    const plan: BookingPlan = {
      id: draft.id ?? newId(),
      trainId: draft.trainId,
      classCode: draft.classCode,
      date: draft.date,
      passengerIds: draft.passengerIds,
      paymentMethodId: draft.paymentMethodId,
      farePerPassenger: draft.farePerPassenger,
      fallbackOrder: draft.fallbackOrder ?? FALLBACK_ORDER_DEFAULT,
      status: draft.status ?? "scheduled",
      createdAt: draft.createdAt ?? Date.now(),
    };
    set((state) => ({ plans: [plan, ...state.plans.filter((existing) => existing.id !== plan.id)] }));
    return plan;
  },
  updatePlan: (id, patch) => set((state) => ({
    plans: state.plans.map((plan) => (plan.id === id ? { ...plan, ...patch } : plan)),
  })),
  removePlan: (id) => set((state) => ({ plans: state.plans.filter((plan) => plan.id !== id) })),
  markBooked: (id, pnr) => set((state) => ({
    plans: state.plans.map((plan) => (plan.id === id ? { ...plan, status: "booked", lastPnr: pnr } : plan)),
  })),
  hydrateSeed: (force = false) => {
    const { plans } = get();
    if (plans.some((plan) => plan.id === SEED_PLAN.id)) return;
    if (plans.length > 0 && !force) return;
    set((state) => ({ plans: [SEED_PLAN, ...state.plans] }));
  },
}), { name: "platform-10-plans" }));

export function findPlan(plans: BookingPlan[], id: string | null | undefined): BookingPlan | undefined {
  return plans.find((plan) => plan.id === id);
}
