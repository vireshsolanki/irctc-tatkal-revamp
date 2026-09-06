"use client";

import Image from "next/image";
import { Eye, EyeOff, X } from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "./Button";
import { useAuthStore } from "@/lib/auth-store";
import { useBookingStore } from "@/lib/store";

export function LoginMenu() {
  const [open, setOpen] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { status, error, challenge, loadCaptcha, signIn, restore, signOut } = useAuthStore();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [audio, setAudio] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const loginMenuOpen = useBookingStore((state) => state.loginMenuOpen);
  const closeLoginMenu = useBookingStore((state) => state.closeLoginMenu);
  // A screen with a signed-out "Save & arm" (etc.) click pops the dialog open
  // by flipping this store flag instead of holding a ref to this component.
  // Derived during render (not synced via an effect) so `dialogOpen` is never
  // one render behind the store; every path that closes the dialog clears
  // both `open` and the store flag so it doesn't immediately reopen.
  const dialogOpen = open || loginMenuOpen;

  useEffect(() => {
    void restore();
  }, [restore]);

  useEffect(() => {
    if (!dialogOpen) return;
    void loadCaptcha();
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDialog();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- closeDialog is a stable local helper, not state
  }, [loadCaptcha, dialogOpen]);

  function closeDialog() {
    setOpen(false);
    closeLoginMenu();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challenge) return;
    setSubmitting(true);
    try {
      await signIn({ loginId, password, captchaId: challenge.challengeId, captchaAnswer });
      closeDialog();
      setCaptchaAnswer("");
      // Hand any parked intent (e.g. planner "Save & arm") back to whichever
      // screen registered itself to resume it, then clear it.
      const { pendingIntent, pendingIntentResumeHandler, clearIntent } = useBookingStore.getState();
      if (pendingIntent && pendingIntentResumeHandler) {
        pendingIntentResumeHandler(pendingIntent);
        clearIntent();
      }
    } finally { setSubmitting(false); }
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-full bg-surface px-4 text-sm font-bold text-rail transition-colors hover:bg-canvas focus:ring-2 focus:ring-saffron">
      {status === "warm" ? "Session ready" : status === "refreshing" ? "Restoring…" : "Sign in"}
    </button>
    {status === "warm" && <button type="button" onClick={() => void signOut()} className="sr-only">Sign out</button>}
    {dialogOpen && <div className="fixed inset-0 z-50 grid place-items-center bg-rail/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="login-title" className="w-full max-w-md rounded-2xl bg-surface p-5 shadow-[var(--shadow-surface)] sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-saffron">Ready before the rush</p>
            <h2 id="login-title" className="mt-1 text-2xl font-extrabold text-ink">Sign in to Platform 10</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Your search and booking choices stay in place while you sign in.</p>
          </div>
          <button ref={closeButton} type="button" onClick={closeDialog} className="grid size-11 shrink-0 place-items-center rounded-full bg-canvas text-ink hover:bg-hairline focus:ring-2 focus:ring-saffron" aria-label="Close sign-in dialog"><X size={20} /></button>
        </div>
        {status === "expired" && <p className="mt-4 text-xs text-muted">Your session expired — sign in again to continue.</p>}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium text-ink">User ID
            <input required value={loginId} onChange={(event) => setLoginId(event.target.value)} autoComplete="username" placeholder="Enter your user ID" className="mt-2 min-h-12 w-full rounded-xl bg-canvas px-4 text-base text-ink placeholder:text-muted focus:ring-2 focus:ring-saffron" />
          </label>
          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-ink">Password</label>
            <span className="relative mt-2 block">
              <input id="login-password" required value={password} onChange={(event) => setPassword(event.target.value)} type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" className="min-h-12 w-full rounded-xl bg-canvas py-3 pl-4 pr-12 text-base text-ink placeholder:text-muted focus:ring-2 focus:ring-saffron" />
              <button type="button" onClick={() => setShowPassword((current) => !current)} className="absolute inset-y-0 right-0 grid min-w-12 place-items-center text-muted hover:text-ink focus:ring-2 focus:ring-saffron" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={20} /> : <Eye size={20} />}</button>
            </span>
          </div>
          <fieldset className="rounded-xl bg-canvas p-3">
            <legend className="px-1 text-sm font-medium text-ink">Verification challenge</legend>
            {audio ? <button type="button" onClick={() => { if (challenge?.audioUrl) new Audio(challenge.audioUrl).play().catch(() => undefined); }} className="min-h-11 rounded-lg bg-surface px-3 text-sm font-bold text-ink focus:ring-2 focus:ring-saffron">Play audio challenge</button> : challenge?.visualUrl ? <Image src={challenge.visualUrl} alt="Visual verification challenge" width={320} height={64} unoptimized className="h-16 w-full rounded-lg bg-surface object-contain" /> : <div className="h-16 animate-pulse rounded-lg bg-hairline" />}
            <div className="mt-2 flex items-center gap-2"><input required value={captchaAnswer} onChange={(event) => setCaptchaAnswer(event.target.value)} aria-label="Challenge answer" placeholder="Enter the answer" className="min-h-11 min-w-0 flex-1 rounded-lg bg-surface px-3 text-base text-ink placeholder:text-muted focus:ring-2 focus:ring-saffron" /><button type="button" onClick={() => setAudio((value) => !value)} className="min-h-11 rounded-lg px-3 text-sm font-bold text-saffron underline focus:ring-2 focus:ring-saffron">{audio ? "Use visual" : "Use audio"}</button></div>
          </fieldset>
          {error && <p role="alert" className="rounded-xl bg-canvas p-3 text-sm leading-5 text-held">{error.message} {error.recovery}</p>}
          <Button type="submit" disabled={submitting || !challenge} className="w-full">{submitting ? "Signing in…" : "Sign in →"}</Button>
        </form>
        <p className="mt-4 text-center text-xs leading-5 text-muted">Your password is sent securely and never stored in this browser.</p>
        {status === "warm" && <button type="button" onClick={() => { void signOut(); closeDialog(); }} className="mt-3 min-h-11 w-full rounded-xl px-3 text-sm font-bold text-saffron underline focus:ring-2 focus:ring-saffron">Sign out</button>}
      </section>
    </div>}
  </>;
}
