import { Suspense } from "react";
import { AppHeader } from "@/components/brand/AppHeader";
import { RaceScreen } from "@/components/RaceScreen";
import { Skeleton } from "@/components/Skeleton";
import { resolveInitialEpoch } from "@/lib/window";

export const runtime = "nodejs";

type RaceParams = Promise<{ planId: string }>;
type RaceSearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

function RaceFallback({ initialEpoch }: { initialEpoch: number }) {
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

export default async function RacePage({ params, searchParams }: { params: RaceParams; searchParams: RaceSearchParams }) {
  const { planId } = await params;
  const sp = await searchParams;
  const { initialEpoch, frozenNow } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);
  const forcedState = first(sp.state);
  const rehearsing = first(sp.rehearse) === "1";
  const rawLead = Number(first(sp.lead) ?? 5);
  const leadSeconds = Number.isFinite(rawLead) ? Math.min(120, Math.max(3, rawLead)) : 5;
  return (
    <Suspense fallback={<RaceFallback initialEpoch={initialEpoch} />}>
      <RaceScreen
        planId={planId}
        initialEpoch={initialEpoch}
        frozenNow={frozenNow}
        forcedState={forcedState}
        rehearsal={rehearsing ? { leadSeconds } : undefined}
      />
    </Suspense>
  );
}
