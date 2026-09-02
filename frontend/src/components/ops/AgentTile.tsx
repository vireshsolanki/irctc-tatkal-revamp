"use client";

import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "../Skeleton";
import { fixtureAgentOps } from "@/fixtures/agent";
import { fetchAgentOps } from "@/lib/contract";

export function AgentTile({ initialEpoch }: { initialEpoch: number }) {
  void initialEpoch;
  const query = useQuery({
    queryKey: ["agent-ops"],
    queryFn: fetchAgentOps,
    refetchInterval: 15_000,
    retry: 1,
  });

  if (query.isLoading) {
    return <Skeleton className="h-44 w-full rounded-2xl" />;
  }

  const isFixture = query.isError || !query.data;
  const data = query.data ?? fixtureAgentOps;

  const formattedTime = new Date(data.generatedAt).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const cells: Array<{ label: string; value: string; tone?: string }> = [
    { label: "Sessions (24 h)", value: data.sessions24h.toLocaleString("en-IN") },
    { label: "Turns", value: data.turns24h.toLocaleString("en-IN") },
    { label: "Tool calls", value: data.toolCalls24h.toLocaleString("en-IN") },
    { label: "p50 turn (ms)", value: data.p50TurnMs.toLocaleString("en-IN") },
    {
      label: "Grounding rejections",
      value: data.groundingRejections.toLocaleString("en-IN"),
      tone: data.groundingRejections > 0 ? "text-held" : undefined,
    },
    { label: "Fallbacks", value: data.fallbacks.toLocaleString("en-IN") },
    { label: "STT seconds", value: data.sttSeconds.toLocaleString("en-IN") },
  ];

  return (
    <div className="overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-surface)]">
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7">
        {cells.map((cell) => (
          <div key={cell.label} className="border-b border-hairline p-5 sm:border-r">
            <p className="text-[13px] font-medium text-muted">{cell.label}</p>
            <p className={`mt-1 text-2xl font-extrabold tabular-nums ${cell.tone ?? "text-ink"}`}>{cell.value}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline px-5 py-3">
        <p className="text-xs text-muted">updated {formattedTime}</p>
        {isFixture && <span className="text-xs font-semibold text-caution">fixture</span>}
      </div>
    </div>
  );
}
