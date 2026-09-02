import { Suspense } from "react";
import { PlansHome } from "@/components/PlansHome";
import { resolveInitialEpoch } from "@/lib/window";

type PlansSearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function PlansPage({ searchParams }: { searchParams: PlansSearchParams }) {
  const sp = await searchParams;
  const { initialEpoch, frozenNow } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);
  return (
    <Suspense fallback={<main data-ready="true" className="min-h-[100dvh] bg-canvas" />}>
      <PlansHome initialEpoch={initialEpoch} frozenNow={frozenNow} />
    </Suspense>
  );
}
