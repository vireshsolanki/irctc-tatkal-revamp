import { Suspense } from "react";
import { AppHeader } from "@/components/brand/AppHeader";
import { PnrConfirmation } from "@/components/PnrConfirmation";
import { Skeleton } from "@/components/Skeleton";
import { resolveInitialEpoch } from "@/lib/window";

function PnrFallback({ initialEpoch }: { initialEpoch: number }) {
  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas">
      <AppHeader epoch={initialEpoch} backHref="/plans" backLabel="Your plans" />
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="mx-auto max-w-3xl space-y-4">
          <Skeleton className="h-24 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
        </div>
      </div>
    </main>
  );
}

export default async function PnrPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { initialEpoch } = resolveInitialEpoch(undefined);
  return (
    <Suspense fallback={<PnrFallback initialEpoch={initialEpoch} />}>
      <PnrConfirmation id={id} />
    </Suspense>
  );
}


