import { Suspense } from "react";
import Link from "next/link";
import { AppHeader } from "@/components/brand/AppHeader";
import { PlansHome } from "@/components/PlansHome";
import { Skeleton } from "@/components/Skeleton";
import { resolveInitialEpoch } from "@/lib/window";

type PlansSearchParams = Promise<Record<string, string | string[] | undefined>>;

function PlansFallback({ initialEpoch }: { initialEpoch: number }) {
  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas">
      <AppHeader
        epoch={initialEpoch}
        rightSlot={
          <Link
            href="/"
            className="inline-flex min-h-9 items-center rounded-control bg-saffron px-3.5 text-xs font-bold text-rail hover:bg-saffron-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-chrome"
          >
            Plan a journey
          </Link>
        }
      />
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="mx-auto max-w-2xl space-y-4">
          <Skeleton className="h-24 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
        </div>
      </div>
    </main>
  );
}

export default async function PlansPage({ searchParams }: { searchParams: PlansSearchParams }) {
  const sp = await searchParams;
  const { initialEpoch, frozenNow } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);
  return (
    <Suspense fallback={<PlansFallback initialEpoch={initialEpoch} />}>
      <PlansHome initialEpoch={initialEpoch} frozenNow={frozenNow} />
    </Suspense>
  );
}

