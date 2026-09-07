"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { BookingResult } from "@/lib/contract";
import type { GroupBooking } from "@/lib/group";

/**
 * `pendingIntent` survives a detour through sign-in: whatever the person was
 * about to do gets parked here, `LoginMenu` opens (via `loginMenuOpen`), and
 * on a successful sign-in `LoginMenu` calls whichever resume handler is
 * currently registered (see `usePendingIntentResume`) with the parked intent,
 * then clears it. "book" is the pre-P2 shape (kept as-is, currently unused by
 * any caller); "save-plan" is P2's planner "Save & arm" intent.
 */
export type PendingIntent =
  | { action: "book"; trainId: string; classCode: string; date: string }
  | { action: "save-plan"; trainId: string; classCode: string; date: string };

export interface ArmCredentials { token: string; beacon: string; expiresAt: number; }
type PendingIntentResumeHandler = (intent: PendingIntent) => void;
interface BookingState {
  armedTrainId: string | null;
  armedClassCode: string | null;
  armedDate: string | null;
  pendingIntent: PendingIntent | null;
  lastBooking: BookingResult | null;
  lastGroup: GroupBooking | null;
  armCredentials: ArmCredentials | null;
  /** Set by a caller (e.g. LivePlannerHost's Save & arm) to pop the LoginMenu open; LoginMenu resets it once it has opened. */
  loginMenuOpen: boolean;
  /** Non-persisted: the component currently able to act on a resumed pendingIntent (registered via `usePendingIntentResume`). */
  pendingIntentResumeHandler: PendingIntentResumeHandler | null;
  arm: (trainId: string, classCode: string, date: string) => void;
  setIntent: (intent: PendingIntent) => void;
  clearIntent: () => void;
  setBooking: (booking: BookingResult) => void;
  setGroup: (group: GroupBooking | null) => void;
  setArmCredentials: (credentials: ArmCredentials) => void;
  clearArmCredentials: () => void;
  openLoginMenu: () => void;
  closeLoginMenu: () => void;
  registerPendingIntentResume: (handler: PendingIntentResumeHandler | null) => void;
}
export const useBookingStore = create<BookingState>()(persist((set) => ({
  armedTrainId: null,
  armedClassCode: null,
  armedDate: null,
  pendingIntent: null,
  lastBooking: null,
  lastGroup: null,
  armCredentials: null,
  loginMenuOpen: false,
  pendingIntentResumeHandler: null,
  arm: (armedTrainId, armedClassCode, armedDate) => set({ armedTrainId, armedClassCode, armedDate }),
  setIntent: (pendingIntent) => set({ pendingIntent }),
  clearIntent: () => set({ pendingIntent: null }),
  setBooking: (lastBooking) => set({ lastBooking }),
  setGroup: (lastGroup) => set({
    lastGroup,
    ...(lastGroup ? { lastBooking: lastGroup.members.find((member) => member.status === "confirmed")?.result ?? lastGroup.members[0]?.result ?? null } : {}),
  }),
  setArmCredentials: (armCredentials) => set({ armCredentials }),
  clearArmCredentials: () => set({ armCredentials: null }),
  openLoginMenu: () => set({ loginMenuOpen: true }),
  closeLoginMenu: () => set({ loginMenuOpen: false }),
  registerPendingIntentResume: (pendingIntentResumeHandler) => set({ pendingIntentResumeHandler }),
}), { name: "platform-10-booking" }));

/**
 * Registers `handler` as the current pending-intent resumer for as long as
 * the calling component is mounted, so `LoginMenu` can hand a parked intent
 * back to whichever screen created it after a successful sign-in. Re-registers
 * on every render (cheap: it just assigns a store field) so the handler
 * always closes over the caller's latest state.
 */
export function usePendingIntentResume(handler: PendingIntentResumeHandler): void {
  const register = useBookingStore((state) => state.registerPendingIntentResume);
  useEffect(() => {
    register(handler);
    return () => register(null);
  });
}
