import { Suspense } from "react";
import { WaitlistBoard } from "../../components/WaitlistBoard";
import { resolveInitialEpoch } from "@/lib/window";

type WaitlistSearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function WaitlistPage({ searchParams }: { searchParams: WaitlistSearchParams }) {
  const sp = await searchParams;
  const { frozenNow } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);
  return (
    <Suspense fallback={<main data-ready="true" className="min-h-[100dvh] bg-canvas" />}>
      <WaitlistBoard frozenNow={frozenNow} />
    </Suspense>
  );
}
