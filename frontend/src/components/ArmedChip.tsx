"use client";

import { Shield, ShieldAlert, ShieldCheck, ShieldOff } from "lucide-react";
import { Button } from "@/components/Button";

export type ArmedChipState = "unarmed" | "armed" | "reverifying" | "expired";

interface ArmedChipProps {
  state: ArmedChipState;
  /** entitlement budget left (from ArmResponse.entitlement, decremented per fire) */
  attemptsRemaining?: number;
  /** epoch ms; ignored when absent */
  expiresAt?: number;
  /** useServerClock value — frozen-safe expiry math */
  nowEpoch: number;
  /** >0 under randomised policy → show "Wave N" */
  queuePosition?: number;
  /** rendered only in the "expired" state */
  onReArm?: () => void;
}

const TONE: Record<ArmedChipState, { wrap: string; icon: typeof Shield }> = {
  unarmed: { wrap: "bg-muted/10 text-muted", icon: Shield },
  armed: { wrap: "bg-clear/10 text-clear", icon: ShieldCheck },
  reverifying: { wrap: "bg-caution/10 text-caution", icon: ShieldAlert },
  expired: { wrap: "bg-held/10 text-held", icon: ShieldOff },
};

const LABEL: Record<ArmedChipState, string> = {
  unarmed: "Arms at T−2:00",
  armed: "Human-verified · armed",
  reverifying: "Re-verifying…",
  expired: "Re-arm to continue",
};

/** Absolute IST time-of-day for a token expiry — a freshness timestamp, not a live clock. */
function expiryLabel(expiresAt: number | undefined, nowEpoch: number): string | null {
  if (!expiresAt || expiresAt <= nowEpoch) return null;
  const time = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date(expiresAt));
  return `expires ${time} IST`;
}

export function ArmedChip({ state, attemptsRemaining, expiresAt, nowEpoch, queuePosition, onReArm }: ArmedChipProps) {
  const tone = TONE[state];
  const Icon = tone.icon;
  const expiry = state === "armed" ? expiryLabel(expiresAt, nowEpoch) : null;
  const attempts = state === "armed" && typeof attemptsRemaining === "number" ? attemptsRemaining : null;
  const wave = typeof queuePosition === "number" && queuePosition > 0 ? queuePosition : null;

  return (
    <div
      className={`flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 rounded-full px-4 py-2 text-sm font-bold transition-colors ${tone.wrap}`}
      role="status"
    >
      <Icon size={16} aria-hidden="true" className="shrink-0" />
      <span>{LABEL[state]}</span>
      {attempts !== null && <span className="font-medium">· {attempts} attempts</span>}
      {expiry && <span className="font-mono text-xs font-medium">· {expiry}</span>}
      {wave !== null && <span className="font-medium">· Wave {wave}</span>}
      {state === "expired" && onReArm && (
        <Button tone="primary" size="sm" pill onClick={onReArm} className="ml-auto">
          Re-arm
        </Button>
      )}
    </div>
  );
}

