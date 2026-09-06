"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MicButton, type MicVisualState } from "@/components/MicButton";
import { PromptBox } from "@/components/PromptBox";
import { MarketingHeader } from "@/components/brand/MarketingHeader";
import { useLanguageStore } from "@/lib/language";
import { useServerClock } from "@/lib/session";
import { useT } from "@/i18n/use-t";
import { TrustStrip } from "./TrustStrip";
import { HowItWorks } from "./HowItWorks";
import { LanguageStrip } from "./LanguageStrip";
import { PlanGallery } from "./PlanGallery";
import { HonestyBlock } from "./HonestyBlock";
import { LandingFooter } from "./LandingFooter";
import { HeroArt } from "./HeroArt";

function generateFallbackSessionId(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return "sess_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function queryWithPassengers(text: string, count: number, passengerLabel: string) {
  return count > 1 ? `${text}, ${passengerLabel}` : text;
}

export function LandingHero({
  initialEpoch,
  tomorrowDate,
  lang,
  micState,
}: {
  initialEpoch: number;
  tomorrowDate: string;
  lang?: "en" | "hi" | "gu";
  micState?: MicVisualState;
}) {
  const router = useRouter();
  const t = useT();
  const language = useLanguageStore((state) => state.language);
  const nowEpoch = useServerClock(initialEpoch);
  const [prompt, setPrompt] = useState("");
  const voiceBase = useRef("");
  const [submitting, setSubmitting] = useState(false);
  const [passengerCount, setPassengerCount] = useState(1);

  useEffect(() => {
    if (lang && (lang === "en" || lang === "hi" || lang === "gu")) {
      useLanguageStore.setState({ language: lang });
    }
  }, [lang]);

  const handleSubmit = async () => {
    const text = prompt.trim();
    if (!text || submitting) return;
    setSubmitting(true);

    let sessionId = "";
    try {
      const res = await fetch("/api/agent/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.sessionId === "string") {
          sessionId = data.sessionId;
        }
      }
    } catch {
      // Fallback below
    }

    if (!sessionId) {
      sessionId = generateFallbackSessionId();
    }

    const query = queryWithPassengers(text, passengerCount, t("common.passengers.many", { count: passengerCount }));
    router.push(`/planner/${sessionId}?q=${encodeURIComponent(query)}&lang=${language}`);
  };

  const examples = [t("landing.example.1"), t("landing.example.2"), t("landing.example.3")].map((value) => ({ label: value, value }));

  function applyVoiceText(text: string, clearBase = false) {
    const base = voiceBase.current;
    setPrompt(base ? `${base} ${text}` : text);
    if (clearBase) voiceBase.current = "";
  }

  const headline = t("landing.headline");
  const [headlinePrefix, headlineSuffix] = headline.split("{time}");
  const hasTimePlaceholder = headlineSuffix !== undefined;
  const headlineAfterTime = headlineSuffix ?? "";

  return (
    <div lang={language} className="min-h-[100dvh] bg-canvas">
      <main data-ready="true">
        <section className="relative overflow-hidden bg-night text-chrome">
          <HeroArt />
          <MarketingHeader epoch={nowEpoch} />
          <div className="relative z-10 mx-auto max-w-[1280px] px-5 pb-12 pt-10 sm:px-8 sm:pb-16 sm:pt-14">
            <div className="mx-auto max-w-5xl min-w-0 text-center">
              <p
                className="mx-auto inline-flex min-h-10 items-center rounded-full border border-saffron/30 bg-saffron/10 px-4 text-sm font-bold text-saffron motion-safe:animate-fade-rise motion-reduce:opacity-100 motion-reduce:transform-none"
                style={{ animationDelay: "0ms" }}
              >
                {t("landing.badge")}
              </p>
              <h1
                className="mx-auto mt-5 max-w-[1000px] break-words text-display font-[650] leading-[0.98] tracking-[-0.03em] text-chrome motion-safe:animate-fade-rise motion-reduce:opacity-100 motion-reduce:transform-none"
                style={{ animationDelay: "80ms" }}
              >
                {hasTimePlaceholder ? (
                  <>
                    {headlinePrefix}
                    <span className="text-saffron">10:00{headlineAfterTime.startsWith(".") ? "." : ""}</span>
                    {headlineAfterTime.startsWith(".") ? headlineAfterTime.slice(1) : headlineAfterTime}
                  </>
                ) : headlinePrefix}
              </h1>
              <p
                className="mx-auto mt-4 max-w-[700px] text-lg text-chrome-muted motion-safe:animate-fade-rise motion-reduce:opacity-100 motion-reduce:transform-none"
                style={{ animationDelay: "160ms" }}
              >
                {t("landing.subheadline")}
              </p>
            </div>
            <div
              id="plan"
              className="mx-auto mt-7 max-w-[1140px] scroll-mt-24 motion-safe:animate-fade-rise motion-reduce:opacity-100 motion-reduce:transform-none"
              style={{ animationDelay: "260ms" }}
            >
              <PromptBox variant="hero" value={prompt} onChange={setPrompt} onSubmit={handleSubmit} disabled={submitting} sending={submitting}
                tag={t("landing.tag.tatkalTomorrow", { date: tomorrowDate })}
                languageHint={<span>{t("landing.languageHint")}</span>} examples={examples}
                passengerCount={passengerCount} onPassengerCountChange={setPassengerCount}>
                <MicButton
                  language={language}
                  disabled={submitting}
                  visualState={micState}
                  onListeningChange={(listening) => { if (listening) voiceBase.current = prompt; }}
                  onInterim={(text) => applyVoiceText(text)}
                  onTranscript={(text) => applyVoiceText(text, true)}
                />
              </PromptBox>
            </div>
          </div>
        </section>
        <div className="mx-auto w-full max-w-[1280px] px-5 sm:px-8">
          <TrustStrip />
          <LanguageStrip />
          <HowItWorks />
          <PlanGallery />
          <HonestyBlock />
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
