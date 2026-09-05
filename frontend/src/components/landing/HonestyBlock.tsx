"use client";

import { CheckCircle2, FlaskConical, type LucideIcon } from "lucide-react";
import { useT } from "@/i18n/use-t";

const real = ["Ten real trains with real Tatkal quotas.", "The booking engine, wallet, and PNR issuance.", "The 10:00 window synchronization."];
const simulated = ["Delay and on-time figures are synthetic estimates.", "Confirmation odds are model predictions.", "Demand counts are synthetic benchmarks.", "No direct connection to IRCTC servers."];

function Disclosure({ title, Icon, items, accent }: { title: string; Icon: LucideIcon; items: string[]; accent: "navy" | "saffron" }) {
  const iconSurface = accent === "navy" ? "bg-rail text-chrome" : "bg-saffron-soft text-ink";
  const marker = accent === "navy" ? "bg-rail" : "bg-saffron";

  return (
    <div className="p-6 sm:p-8">
      <div className="flex items-center gap-4">
        <span className={`grid size-11 place-items-center rounded-xl ${iconSurface}`}>
          <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-medium text-muted">What we can say plainly</p>
          <h3 className="mt-1 text-xl font-semibold tracking-tight text-ink">{title}</h3>
        </div>
      </div>
      <ul className="mt-7 space-y-4 text-sm leading-relaxed text-muted">
        {items.map((item) => (
          <li key={item} className="flex gap-3">
            <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${marker}`} aria-hidden="true" />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HonestyBlock() {
  const t = useT();

  return (
    <section id="honesty" aria-label="System honesty" className="my-24 scroll-mt-12">
      <div className="max-w-2xl">
        <span className="block h-px w-12 bg-saffron" aria-hidden="true" />
        <p className="mt-4 text-sm font-medium text-muted">Straightforward by design</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{t("landing.honesty.title")}</h2>
      </div>
      <div className="mt-8 overflow-hidden rounded-[var(--radius-card)] border border-hairline bg-surface sm:grid sm:grid-cols-2 sm:divide-x sm:divide-hairline">
        <Disclosure title="Real" Icon={CheckCircle2} items={real} accent="navy" />
        <Disclosure title="Simulated" Icon={FlaskConical} items={simulated} accent="saffron" />
      </div>
    </section>
  );
}
