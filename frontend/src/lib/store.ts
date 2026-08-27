"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { BookingResult } from "@/lib/contract";

export interface PendingIntent { action: "book"; trainId: string; classCode: string; date: string; }
export interface ArmCredentials { token: string; beacon: string; expiresAt: number; }
interface BookingState {
  armedTrainId: string | null;
  armedClassCode: string | null;
  armedDate: string | null;
  pendingIntent: PendingIntent | null;
  lastBooking: BookingResult | null;
  armCredentials: ArmCredentials | null;
  arm: (trainId: string, classCode: string, date: string) => void;
  setIntent: (intent: PendingIntent) => void;
  clearIntent: () => void;
  setBooking: (booking: BookingResult) => void;
  setArmCredentials: (credentials: ArmCredentials) => void;
  clearArmCredentials: () => void;
}
export const useBookingStore = create<BookingState>()(persist((set) => ({
  armedTrainId: null,
  armedClassCode: null,
  armedDate: null,
  pendingIntent: null,
  lastBooking: null,
  armCredentials: null,
  arm: (armedTrainId, armedClassCode, armedDate) => set({ armedTrainId, armedClassCode, armedDate }),
  setIntent: (pendingIntent) => set({ pendingIntent }),
  clearIntent: () => set({ pendingIntent: null }),
  setBooking: (lastBooking) => set({ lastBooking }),
  setArmCredentials: (armCredentials) => set({ armCredentials }),
  clearArmCredentials: () => set({ armCredentials: null }),
}), { name: "platform-10-booking" }));
