import { Suspense } from "react";
import { WaitlistBoard } from "../../components/WaitlistBoard";

type WaitlistSearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

export default async function WaitlistPage({ searchParams }: { searchParams: WaitlistSearchParams }) {
  const params = await searchParams;
  return (
    <Suspense fallback={<main data-ready="true" className="min-h-[100dvh] bg-canvas" />}>
      <WaitlistBoard frozenNow={first(params.now)} />
    </Suspense>
  );
}
