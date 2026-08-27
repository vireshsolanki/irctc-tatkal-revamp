import { Suspense } from "react";
import { OpsDashboard } from "@/components/OpsDashboard";
import { resolveInitialEpoch } from "@/lib/window";

type OpsSearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function OpsPage({ searchParams }: { searchParams: OpsSearchParams }) {
  const sp = await searchParams;
  const { initialEpoch, frozenNow } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);
  return (
    <Suspense fallback={<main data-ready="true" className="min-h-[100dvh] bg-canvas" />}>
      <OpsDashboard initialEpoch={initialEpoch} frozenNow={frozenNow} />
    </Suspense>
  );
}
