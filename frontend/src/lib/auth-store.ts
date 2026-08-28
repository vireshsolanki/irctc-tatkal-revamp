"use client";

import { create } from "zustand";
import { clearAuth, fetchSession, getAccessToken, getStoredRefreshToken, issueCaptcha, login, logout, refresh, tokenExpiresAt, type AuthErrorBody, type CaptchaChallenge, type LoginRequest } from "@/lib/auth";
import type { AuthSession } from "@/lib/auth";

interface AuthState {
  status: "signed-out" | "refreshing" | "warm" | "expired";
  error: AuthErrorBody | null;
  challenge: CaptchaChallenge | null;
  setError: (error: AuthErrorBody | null) => void;
  loadCaptcha: () => Promise<void>;
  signIn: (credentials: LoginRequest) => Promise<void>;
  restore: () => Promise<void>;
  signOut: () => Promise<void>;
}

function normalizedError(error: unknown): AuthErrorBody {
  const candidate = error as Error & Partial<AuthErrorBody>;
  return { message: candidate.message ?? "Sign in could not be completed.", recovery: candidate.recovery ?? "Check your details and try again.", retryAfter: candidate.retryAfter };
}

export const useAuthStore = create<AuthState>((set) => ({
  status: "signed-out", error: null, challenge: null,
  setError: (error) => set({ error }),
  loadCaptcha: async () => {
    try { set({ challenge: await issueCaptcha(), error: null }); }
    catch (error) { set({ error: normalizedError(error) }); }
  },
  signIn: async (credentials) => {
    try { await login(credentials); set({ status: "warm", error: null, challenge: null }); }
    catch (error) { set({ status: "signed-out", error: normalizedError(error) }); void issueCaptcha().then((challenge) => set({ challenge })).catch(() => undefined); throw error; }
  },
  restore: async () => {
    // A still-valid access token needs no rotation — refresh tokens are single-use,
    // so rotating on every mount turns any replay into a forced sign-out.
    if (getAccessToken() && Date.now() < tokenExpiresAt() - 30_000) {
      try { const session: AuthSession = await fetchSession(); set({ status: session.state, error: null }); return; }
      catch { /* fall through to a full refresh */ }
    }
    if (!getStoredRefreshToken()) return;
    set({ status: "refreshing", error: null });
    try { await refresh(); const session: AuthSession = await fetchSession(); set({ status: session.state, error: null }); }
    catch (error) { clearAuth(); set({ status: "expired", error: normalizedError(error) }); }
  },
  signOut: async () => { await logout(); set({ status: "signed-out", error: null, challenge: null }); },
}));
