"use client";

import { paymentMethods } from "@/fixtures/trains";

export function BookingPayment() {
  return (
    <section aria-labelledby="payment-title" className="rounded-2xl bg-surface p-5 shadow-[var(--shadow-surface)] sm:p-6">
      <p className="text-xs font-bold text-muted">Step 3</p><h2 id="payment-title" className="mt-1 text-xl font-extrabold">Payment, armed</h2>
      {paymentMethods.map((method, index) => <label key={method.id} className={`mt-2 flex ${index === 0 ? "min-h-16 bg-rail px-4 text-chrome" : "min-h-14 bg-canvas px-4 text-ink"} cursor-pointer items-center gap-3 rounded-xl py-3 focus-within:ring-2 focus-within:ring-saffron`}><input type="radio" name="payment" defaultChecked={index === 0} className="h-4 w-4 accent-saffron" /><span className="flex-1"><span className="block text-sm font-bold">{method.label} · {method.detail}</span><span className={`mt-1 block text-xs ${index === 0 ? "text-chrome/70" : "text-muted"}`}>{index === 0 ? "Ready for one-tap approval" : "Choose after this booking if needed"}</span></span>{index === 0 && <span className="rounded-full bg-chrome/10 px-2 py-1 text-xs font-bold">Armed</span>}</label>)}
      <p className="mt-4 text-xs leading-5 text-muted">Your payment method stays armed for this train and date. It will never be charged before you confirm.</p>
    </section>
  );
}
