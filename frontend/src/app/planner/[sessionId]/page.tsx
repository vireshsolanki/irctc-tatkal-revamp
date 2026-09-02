import { Suspense } from "react";
import { FixturePlannerHost } from "@/components/planner/FixturePlannerHost";
import { FIXTURE_SCENARIOS, type FixtureScenario } from "@/fixtures/agent";
import { isLanguage, type Language } from "@/lib/language";
import { resolveInitialEpoch } from "@/lib/window";

export const runtime = "nodejs";

type PlannerPageProps = {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function PlannerSessionPage({ params, searchParams }: PlannerPageProps) {
  const { sessionId } = await params;
  const sp = await searchParams;

  const rawState = typeof sp.state === "string" ? sp.state : undefined;
  const scenario: FixtureScenario =
    rawState && (FIXTURE_SCENARIOS as readonly string[]).includes(rawState)
      ? (rawState as FixtureScenario)
      : "idle";

  const rawLang = typeof sp.lang === "string" ? sp.lang : undefined;
  const language: Language = isLanguage(rawLang) ? rawLang : "en";

  const initialQuery = typeof sp.q === "string" ? sp.q : undefined;
  const { initialEpoch } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);

  // P2 swaps in LivePlannerHost when no ?state= is present
  return (
    <Suspense fallback={<main data-ready="true" className="min-h-[100dvh] bg-canvas" />}>
      <FixturePlannerHost
        sessionId={sessionId}
        scenario={scenario}
        language={language}
        initialEpoch={initialEpoch}
        initialQuery={initialQuery}
      />
    </Suspense>
  );
}
