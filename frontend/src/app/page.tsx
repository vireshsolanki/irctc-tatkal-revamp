import { Suspense } from "react";
import { LandingHero } from "@/components/landing/LandingHero";
import type { MicVisualState } from "@/components/MicButton";
import { resolveInitialEpoch } from "@/lib/window";

type HomeSearchParams = Promise<Record<string, string | string[] | undefined>>;

function formatTomorrowIST(epoch: number): string {
  const tomorrow = new Date(epoch + 86_400_000);
  const formatted = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(tomorrow);
  return formatted.replace(/,/g, "");
}

export default async function HomePage({ searchParams }: { searchParams: HomeSearchParams }) {
  const sp = await searchParams;
  const { initialEpoch } = resolveInitialEpoch(typeof sp.now === "string" ? sp.now : undefined);
  const tomorrowDate = formatTomorrowIST(initialEpoch);
  const state = typeof sp.state === "string" ? sp.state : undefined;
  const micState: MicVisualState | undefined = state === "listening" || state === "processing" || state === "unavailable" || state === "error" ? state : undefined;

  return (
    <Suspense fallback={<main aria-busy="true" className="min-h-[100dvh] bg-canvas" />}>
      <LandingHero initialEpoch={initialEpoch} tomorrowDate={tomorrowDate} micState={micState} lang={typeof sp.lang === "string" && (sp.lang === "en" || sp.lang === "hi" || sp.lang === "gu") ? sp.lang : undefined} />
    </Suspense>
  );
}
