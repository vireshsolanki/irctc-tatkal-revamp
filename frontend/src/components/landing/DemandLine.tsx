"use client";

import { useQuery } from "@tanstack/react-query";
import { fixtureAgentOps } from "@/fixtures/agent";
import { useT } from "@/i18n/use-t";
import { fetchAgentOps } from "@/lib/contract";

export function DemandLine() {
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
    <div className="my-8 flex min-h-11 items-center justify-center gap-2 text-center text-xs font-medium text-muted">
      <span
        className="inline-block h-2 w-2 rounded-full bg-clear animate-pulse"
        aria-hidden="true"
      />
      <span>{t("landing.demand", { count })}</span>
    </div>
  );
}
