import { Suspense } from "react";
import { PlanDashboard } from "@/components/PlanDashboard";
import { resolveInitialEpoch } from "@/lib/window";

export const runtime = "nodejs";

type PlanSearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function PlanNewPage({ searchParams }: { searchParams: PlanSearchParams }) {
  const sp = await searchParams;
  const { initialEpoch, frozenNow } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);
  return (
    <Suspense fallback={<main data-ready="true" className="min-h-[100dvh] bg-canvas" />}>
      <PlanDashboard initialEpoch={initialEpoch} frozenNow={frozenNow} />
    </Suspense>
  );
}
