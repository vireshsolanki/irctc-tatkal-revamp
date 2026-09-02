"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock } from "@/components/Clock";
import { LanguagePill } from "@/components/LanguagePill";
import { LoginMenu } from "@/components/LoginMenu";
import { MicButton } from "@/components/MicButton";
import { PromptBox } from "@/components/PromptBox";
import { useLanguageStore } from "@/lib/language";
import { useServerClock } from "@/lib/session";
import { useT } from "@/i18n/use-t";
import { FactsStrip } from "./FactsStrip";
import { HowItWorks } from "./HowItWorks";
import { DemandLine } from "./DemandLine";
import { LanguageStrip } from "./LanguageStrip";
import { PlanGallery } from "./PlanGallery";
import { HonestyBlock } from "./HonestyBlock";
import { LandingFooter } from "./LandingFooter";

function generateFallbackSessionId(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return "sess_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function LandingHero({
  initialEpoch,
  tomorrowDate,
  lang,
}: {
  initialEpoch: number;
  tomorrowDate: string;
  lang?: "en" | "hi" | "gu";
}) {
  const router = useRouter();
  const t = useT();
  const language = useLanguageStore((state) => state.language);
  const nowEpoch = useServerClock(initialEpoch);
  const [prompt, setPrompt] = useState("");
  const [submitting, setSubmitting] = useState(false);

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

    router.push(`/planner/${sessionId}?q=${encodeURIComponent(text)}&lang=${language}`);
  };

  const examples = [
    t("landing.example.1"),
    t("landing.example.2"),
    t("landing.example.3"),
  ];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas">
      {/* Header bar matching PlansHome */}
      <header className="bg-rail text-chrome">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center rounded focus:outline-none focus:ring-2 focus:ring-chrome"
            >
              <p className="text-sm font-bold tracking-wide">
                Platform <span className="text-board">10</span>
              </p>
            </Link>
            <nav className="flex items-center gap-4 text-xs font-medium text-chrome-muted">
              <a
                href="#how"
                className="flex min-h-11 items-center rounded transition-colors hover:text-chrome focus:outline-none focus:ring-2 focus:ring-chrome"
              >
                {t("nav.howItWorks")}
              </a>
              <Link
                href="/showcase"
                className="flex min-h-11 items-center rounded transition-colors hover:text-chrome focus:outline-none focus:ring-2 focus:ring-chrome"
              >
                {t("nav.forJudges")}
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguagePill />
            <Clock epoch={nowEpoch} />
            <LoginMenu />
          </div>
        </div>
      </header>

      {/* Hero section */}
      <main data-ready="true" className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 sm:px-8 sm:py-16">
        <div className="space-y-8">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            {t("landing.headline")}
          </h1>

          <PromptBox
            value={prompt}
            onChange={setPrompt}
            onSubmit={handleSubmit}
            disabled={submitting}
            tag={t("landing.tag.tatkalTomorrow", { date: tomorrowDate })}
          >
            <MicButton
              language={language}
              disabled={submitting}
              onTranscript={(transcript) =>
                setPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript))
              }
            />
          </PromptBox>

          <div className="flex flex-wrap items-center gap-2">
            {examples.map((example, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setPrompt(example)}
                className="inline-flex min-h-11 items-center rounded-full border border-hairline bg-surface px-4 text-xs font-medium text-ink transition-colors hover:bg-canvas focus:outline-none focus:ring-2 focus:ring-rail"
              >
                {example}
              </button>
            ))}
          </div>

          <p className="text-sm leading-relaxed text-muted">
            {t("landing.helper")}
          </p>
        </div>

        <FactsStrip />
        <HowItWorks />
        <DemandLine />
        <LanguageStrip />
        <PlanGallery />
        <HonestyBlock />
      </main>

      <LandingFooter />
    </div>
  );
}
