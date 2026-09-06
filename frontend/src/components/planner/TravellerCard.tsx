"use client";

import { motion } from "framer-motion";
import { ShieldCheck, Wallet } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { traveller } from "@/fixtures/traveller";
import { savedPassengers } from "@/fixtures/trains";
import { fetchWalletBalance } from "@/lib/contract";
import { useAuthStore } from "@/lib/auth-store";
import { useEnter } from "@/lib/use-enter";
import { cardEnter } from "@/lib/motion";
import { useT } from "@/i18n/use-t";

export interface TravellerCardProps {
  passengerCount?: number;
}

export function TravellerCard({ passengerCount }: TravellerCardProps) {
  const t = useT();
  const enterProps = useEnter(cardEnter);
  const status = useAuthStore((s) => s.status);

  const { data: wallet } = useQuery({
    queryKey: ["wallet"],
    queryFn: fetchWalletBalance,
    enabled: status === "warm",
    retry: false,
  });

  const isLive = Boolean(wallet);
  const availablePaise = wallet ? wallet.availablePaise : traveller.demoBalancePaise;
  const heldPaise = wallet ? wallet.heldPaise : 0;
  const availableRupees = Math.round(availablePaise / 100);
  const heldRupees = Math.round(heldPaise / 100);

  const initials = traveller.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const companions = savedPassengers.slice(0, passengerCount ?? savedPassengers.length);

  return (
    <motion.div
      {...enterProps}
      className="space-y-4 rounded-card border border-hairline bg-surface p-5 text-ink shadow-level-1"
    >
      <div className="space-y-2">
        <div className="text-xs font-semibold text-muted">{t("traveller.title")}</div>
        <div className="flex items-center gap-3">
          <div
            className="grid size-10 place-items-center rounded-full bg-rail font-semibold text-chrome"
            aria-hidden="true"
          >
            {initials}
          </div>
          <div className="min-w-0">
            <div className="text-base font-semibold leading-tight text-ink">{traveller.name}</div>
            <div className="text-xs text-muted">IRCTC · {traveller.irctcId}</div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 font-medium text-clear"
          title="Verified 14 Aug 2026"
        >
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          {t("traveller.aadhaarLinked")}
        </span>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 font-medium text-ink">
          <Wallet className="size-3.5" aria-hidden="true" />
          <span>
            {t("traveller.wallet")} ₹{availableRupees.toLocaleString("en-IN")}
          </span>
          {!isLive && (
            <span className="text-muted font-normal">({t("traveller.demoBalance")})</span>
          )}
          {heldRupees > 0 && (
            <span className="text-muted font-normal">
              {" "}· ₹{heldRupees.toLocaleString("en-IN")} {t("traveller.held")}
            </span>
          )}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <div className="text-muted">{t("traveller.age")}</div>
          <div className="font-medium text-ink">{traveller.age} · {traveller.gender}</div>
        </div>
        <div>
          <div className="text-muted">{t("traveller.mobile")}</div>
          <div className="font-medium text-ink">{traveller.mobileMasked}</div>
        </div>
        <div>
          <div className="text-muted">{t("traveller.email")}</div>
          <div className="font-medium text-ink truncate" title={traveller.emailMasked}>
            {traveller.emailMasked}
          </div>
        </div>
        <div>
          <div className="text-muted">{t("traveller.berthPref")}</div>
          <div className="font-medium text-ink">{traveller.berthPreference}</div>
        </div>
      </div>

      {companions.length > 0 && (
        <div className="space-y-1.5 border-t border-hairline pt-3">
          <div className="text-xs font-semibold text-muted">{t("traveller.with")}</div>
          <ul className="space-y-1 text-xs">
            {companions.map((passenger) => (
              <li key={passenger.id} className="text-muted">
                <span className="font-medium text-ink">{passenger.name}</span> · {passenger.type}
              </li>
            ))}
          </ul>
        </div>
      )}
    </motion.div>
  );
}
