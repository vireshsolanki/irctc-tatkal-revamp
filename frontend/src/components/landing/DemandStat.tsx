"use client";

import { useQuery } from "@tanstack/react-query";
import { fixtureAgentOps } from "@/fixtures/agent";
import { useT } from "@/i18n/use-t";
import { fetchAgentOps } from "@/lib/contract";

export function DemandStat() {
  const t = useT();
  const { data } = useQuery({
    queryKey: ["agent-ops-summary"],
    queryFn: async () => {
      try {
        return await fetchAgentOps();
      } catch {
        return fixtureAgentOps;
      }
    },
  });

  const count = (data?.sessions24h ?? fixtureAgentOps.sessions24h).toLocaleString("en-IN");

  return (
    <div
      className="inline-flex min-w-[12rem] max-w-full items-center justify-center gap-2 rounded-full border border-hairline bg-surface px-3.5 py-2 text-center text-sm text-ink tabular-nums"
      aria-live="polite"
      aria-atomic="true"
    >
      <span className="sr-only">{t("landing.demand.label")}</span>
      <span className="size-2 rounded-full bg-clear" aria-hidden="true" />
      <span className="min-w-0 break-words">{t("landing.demand", { count })}</span>
    </div>
  );
}

export default DemandStat;
