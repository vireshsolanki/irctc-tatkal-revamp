import { Suspense } from "react";
import { AppHeader } from "@/components/brand/AppHeader";
import { Skeleton } from "@/components/Skeleton";
import { WaitlistBoard } from "@/components/WaitlistBoard";
import { resolveInitialEpoch } from "@/lib/window";

type WaitlistSearchParams = Promise<Record<string, string | string[] | undefined>>;

function WaitlistFallback({ initialEpoch }: { initialEpoch: number }) {
  return (
    <main data-ready="true" className="min-h-[100dvh] bg-canvas">
      <AppHeader epoch={initialEpoch} backHref="/plans" backLabel="Your plans" subtitle="Waitlist" />
      <div className="mx-auto w-full max-w-[1280px] px-5 py-8 sm:px-8 sm:py-10">
        <div className="max-w-3xl space-y-4">
          <Skeleton className="h-24 rounded-card" />
          <Skeleton className="h-24 rounded-card" />
        </div>
      </div>
    </main>
  );
}

export default async function WaitlistPage({ searchParams }: { searchParams: WaitlistSearchParams }) {
  const sp = await searchParams;
  const { initialEpoch, frozenNow } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);
  return (
    <Suspense fallback={<WaitlistFallback initialEpoch={initialEpoch} />}>
      <WaitlistBoard initialEpoch={initialEpoch} frozenNow={frozenNow} />
    </Suspense>
  );
}
