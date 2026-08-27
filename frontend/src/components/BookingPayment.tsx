"use client";

import type { PaymentMethod, TatkalWindowResponse, WalletBalanceResponse } from "@/lib/contract";

function formatRupees(paise: number) {
  return `₹${(paise / 100).toLocaleString("en-IN")}`;
}

function formatOpenAt(window: TatkalWindowResponse | null) {
  if (!window) return "Tatkal window timing is loading.";
  return new Date(window.opensAt).toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  }) + " IST";
}

export function BookingPayment({
  method,
  requiredPaise,
  wallet,
  walletMessage,
  window,
}: {
  method: PaymentMethod;
  requiredPaise: number;
  wallet: WalletBalanceResponse | null;
  walletMessage?: string | null;
  window: TatkalWindowResponse | null;
}) {
  const funded = wallet ? wallet.availablePaise >= requiredPaise : false;

  return (
    <section aria-labelledby="payment-title" className="rounded-2xl bg-surface p-5 shadow-[var(--shadow-surface)] sm:p-6">
      <p className="text-xs font-bold text-muted">Step 3</p>
      <h2 id="payment-title" className="mt-1 text-xl font-extrabold">RailWallet, staged</h2>
      <label className="mt-2 flex min-h-16 cursor-pointer items-center gap-3 rounded-xl bg-rail px-4 py-3 text-chrome focus-within:ring-2 focus-within:ring-saffron">
        <input type="radio" name="payment" checked readOnly className="h-4 w-4 accent-saffron" />
        <span className="flex-1">
          <span className="block text-sm font-bold">{method.label} · {method.detail}</span>
          <span className="mt-1 block text-xs text-chrome/70">RailWallet must be funded before the Tatkal window opens. Deduction happens only after you confirm.</span>
        </span>
        <span className="rounded-full bg-chrome/10 px-2 py-1 text-xs font-bold">Armed</span>
      </label>
      <div className="mt-4 rounded-xl bg-canvas p-4 text-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="font-bold text-ink">Required for this booking</span>
          <span className="font-extrabold tabular-nums text-ink">{formatRupees(requiredPaise)}</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-muted">Available balance</span>
          <span className={`font-bold tabular-nums ${funded ? "text-clear" : "text-held"}`}>{wallet ? formatRupees(wallet.availablePaise) : "Sign in to load"}</span>
        </div>
        {wallet && wallet.heldPaise > 0 ? <div className="mt-2 flex items-center justify-between gap-3 text-muted"><span>Already reserved</span><span className="font-bold tabular-nums">{formatRupees(wallet.heldPaise)}</span></div> : null}
        <p className={`mt-3 text-xs leading-5 ${funded ? "text-muted" : "text-held"}`}>{walletMessage ?? (funded ? `Tatkal opens ${formatOpenAt(window)}.` : `Top up before ${formatOpenAt(window)} to keep one-tap booking available.`)}</p>
      </div>
    </section>
  );
}
