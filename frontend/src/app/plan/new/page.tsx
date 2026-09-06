import { Suspense } from "react";
import { AppHeader } from "@/components/brand/AppHeader";
import { PlanDashboard } from "@/components/PlanDashboard";
import { Skeleton } from "@/components/Skeleton";
import { resolveInitialEpoch } from "@/lib/window";

export const runtime = "nodejs";

type PlanSearchParams = Promise<Record<string, string | string[] | undefined>>;

function PlanNewFallback({ initialEpoch }: { initialEpoch: number }) {
  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas">
      <AppHeader epoch={initialEpoch} backHref="/" backLabel="Home" subtitle="Quick mode" />
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="max-w-3xl space-y-4">
          <Skeleton className="h-24 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
        </div>
      </div>
    </main>
  );
}

export default async function PlanNewPage({ searchParams }: { searchParams: PlanSearchParams }) {
  const sp = await searchParams;
  const { initialEpoch, frozenNow } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);
  return (
    <Suspense fallback={<PlanNewFallback initialEpoch={initialEpoch} />}>
      <PlanDashboard initialEpoch={initialEpoch} frozenNow={frozenNow} />
    </Suspense>
  );
}
