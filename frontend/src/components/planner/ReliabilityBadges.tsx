import { TriangleAlert } from "lucide-react";
import { useT } from "@/i18n/use-t";
import type { ReliabilitySummary } from "@/agent/schemas";

export interface ReliabilityBadgesProps {
  reliability?: ReliabilitySummary;
  isSpecial?: boolean;
  compact?: boolean;
  pillClassName?: string;
}

export function ReliabilityBadges({
  reliability,
  isSpecial,
  compact = false,
  pillClassName,
}: ReliabilityBadgesProps) {
  const t = useT();

  const textLine = reliability
    ? `${t("card.usuallyLate", { minutes: reliability.avgDelayMin })} · ${t("card.onTime", { pct: reliability.onTimePct })}`
    : "—";

  if (compact) {
    const compactPillClassName = pillClassName ?? "inline-flex items-center gap-1.5 rounded-full border border-hairline bg-canvas px-2.5 py-1 text-[11px] font-medium text-muted";
    return (
      <>
        <span className={compactPillClassName}>{textLine}</span>
        {isSpecial && (
          <span className={`${compactPillClassName} text-caution`}>
            <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t("card.special")}</span>
          </span>
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-1 text-xs">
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
