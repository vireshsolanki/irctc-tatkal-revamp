import { TriangleAlert } from "lucide-react";
import { useT } from "@/i18n/use-t";
import type { ReliabilitySummary } from "@/agent/schemas";

export interface ReliabilityBadgesProps {
  reliability?: ReliabilitySummary;
  isSpecial?: boolean;
  compact?: boolean;
}

export function ReliabilityBadges({
  reliability,
  isSpecial,
  compact = false,
}: ReliabilityBadgesProps) {
  const t = useT();

  const textLine = reliability
    ? `${t("card.usuallyLate", { minutes: reliability.avgDelayMin })} · ${t("card.onTime", { pct: reliability.onTimePct })}`
    : "—";

  return (
    <div className={compact ? "flex flex-col gap-1 text-xs" : "flex flex-col gap-1 text-xs"}>
      <span className="text-muted">{textLine}</span>
      {isSpecial && (
        <span className="flex items-center gap-1.5 text-caution">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t("card.special")}</span>
        </span>
      )}
    </div>
  );
}
