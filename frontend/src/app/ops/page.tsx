import { Suspense } from "react";
import { AppHeader } from "@/components/brand/AppHeader";
import { OpsDashboard } from "@/components/OpsDashboard";
import { Skeleton } from "@/components/Skeleton";
import { resolveInitialEpoch } from "@/lib/window";

type OpsSearchParams = Promise<Record<string, string | string[] | undefined>>;

function OpsFallback({ initialEpoch }: { initialEpoch: number }) {
  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas">
      <AppHeader epoch={initialEpoch} subtitle="Race ops" />
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="space-y-4">
          <Skeleton className="h-48 w-full rounded-card" />
          <Skeleton className="h-64 w-full rounded-card" />
        </div>
      </div>
    </main>
  );
}

export default async function OpsPage({ searchParams }: { searchParams: OpsSearchParams }) {
  const sp = await searchParams;
  const { initialEpoch, frozenNow } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);
  return (
    <Suspense fallback={<OpsFallback initialEpoch={initialEpoch} />}>
      <OpsDashboard initialEpoch={initialEpoch} frozenNow={frozenNow} />
    </Suspense>
  );
}
