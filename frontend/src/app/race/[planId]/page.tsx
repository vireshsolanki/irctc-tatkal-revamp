import { Suspense } from "react";
import { RaceScreen } from "@/components/RaceScreen";
import { resolveInitialEpoch } from "@/lib/window";

export const runtime = "nodejs";

type RaceParams = Promise<{ planId: string }>;
type RaceSearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

export default async function RacePage({ params, searchParams }: { params: RaceParams; searchParams: RaceSearchParams }) {
  const { planId } = await params;
  const sp = await searchParams;
  const { initialEpoch, frozenNow } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);
  const forcedState = first(sp.state);
  return (
    <Suspense fallback={<main data-ready="true" className="min-h-[100dvh] bg-canvas" />}>
      <RaceScreen planId={planId} initialEpoch={initialEpoch} frozenNow={frozenNow} forcedState={forcedState} />
    </Suspense>
  );
}
