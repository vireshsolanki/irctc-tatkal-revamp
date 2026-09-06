import { Suspense } from "react";
import { FixturePlannerHost } from "@/components/planner/FixturePlannerHost";
import { LivePlannerHost } from "@/components/planner/LivePlannerHost";
import { PlannerShellFallback } from "@/components/planner/PlannerShellFallback";
import { FIXTURE_SCENARIOS, type FixtureScenario } from "@/fixtures/agent";
import { t as serverT } from "@/i18n";
import { isLanguage, type Language } from "@/lib/language";
import { resolveInitialEpoch } from "@/lib/window";

export const runtime = "nodejs";

type PlannerPageProps = {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function fallbackLabel(language: Language, key: string, english: string) {
  const value = serverT(language, key);
  return value === key ? english : value;
}

export default async function PlannerSessionPage({ params, searchParams }: PlannerPageProps) {
  const { sessionId } = await params;
  const sp = await searchParams;

  const rawState = typeof sp.state === "string" ? sp.state : undefined;

  const rawLang = typeof sp.lang === "string" ? sp.lang : undefined;
  const language: Language = isLanguage(rawLang) ? rawLang : "en";

  const initialQuery = typeof sp.q === "string" ? sp.q : undefined;
  const rawNow = typeof sp.now === "string" ? sp.now : undefined;
  const { initialEpoch } = resolveInitialEpoch(rawNow);

  const fallback = (
    <PlannerShellFallback
      initialEpoch={initialEpoch}
      query={initialQuery}
      subtitle={serverT(language, "planner.subtitle")}
      labels={{
        today: fallbackLabel(language, "thread.today", "Today"),
        back: fallbackLabel(language, "planner.back", "Home"),
        yourPlan: fallbackLabel(language, "planner.yourPlan", "Your plan"),
        noPlanYet: fallbackLabel(language, "planner.noPlanYet", "No train picked yet"),
        placeholder: fallbackLabel(language, "landing.placeholder", "Tell me where you’re going tomorrow"),
      }}
    />
  );

  // `?state=` (screenshots and e2e mock states) keeps the deterministic fixture
  // host; otherwise this is a real session, wired to the live chat route.
  const isFixtureState = rawState && rawState !== "confirm-slots" && (FIXTURE_SCENARIOS as readonly string[]).includes(rawState);
  if (isFixtureState) {
    return (
      <Suspense fallback={fallback}>
        <FixturePlannerHost
          sessionId={sessionId}
          scenario={rawState as FixtureScenario}
          language={language}
          initialEpoch={initialEpoch}
          initialQuery={initialQuery}
        />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={fallback}>
      <LivePlannerHost
        sessionId={sessionId}
        language={language}
        initialEpoch={initialEpoch}
        now={rawNow}
        initialQuery={initialQuery}
      />
    </Suspense>
  );
}
