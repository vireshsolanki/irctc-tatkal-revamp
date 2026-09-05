"use client";

import { Radio } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { fixtureAgentOps } from "@/fixtures/agent";
import { useT } from "@/i18n/use-t";
import { fetchAgentOps } from "@/lib/contract";

export function DemandLine() {
  const t = useT();
  const { data } = useQuery({
    queryKey: ["agent-ops-summary"],
    queryFn: async () => {
      try { return await fetchAgentOps(); } catch { return fixtureAgentOps; }
    },
  });
  const count = (data?.sessions24h ?? fixtureAgentOps.sessions24h).toLocaleString("en-IN");

  return (
    <section aria-label="Live planner demand" className="my-16 border-y border-hairline bg-surface py-5 sm:my-20 sm:py-6">
      <div className="grid items-center gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-6">
        <div className="flex items-center gap-3 text-xs font-medium text-ink">
          <span className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] bg-saffron-soft text-saffron" aria-hidden="true">
            <Radio className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-clear" aria-hidden="true" />
            Live planner demand
          </span>
        </div>
        <p className="text-sm font-medium text-ink sm:text-right [font-variant-numeric:tabular-nums]">
          {t("landing.demand", { count })}
        </p>
      </div>
    </section>
  );
}
