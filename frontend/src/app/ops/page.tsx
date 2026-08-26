import { Suspense } from "react";
import { OpsDashboard } from "@/components/OpsDashboard";

type OpsSearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

export default async function OpsPage({ searchParams }: { searchParams: OpsSearchParams }) {
  const params = await searchParams;
  const now = first(params.now);
  const epoch = (now ? new Date(now) : new Date()).getTime();
  return (
    <Suspense fallback={<main data-ready="true" className="min-h-[100dvh] bg-canvas" />}>
      <OpsDashboard initialEpoch={epoch} frozenNow={now} />
    </Suspense>
  );
}
