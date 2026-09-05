"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import {
  LANGUAGES,
  LANGUAGE_SHORT,
  detectLanguage,
  isLanguage,
  useLanguageStore,
  type Language,
} from "@/lib/language";

export function LanguagePill({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  const language = useLanguageStore((state) => state.language);
  const explicit = useLanguageStore((state) => state.explicit);
  const setLanguage = useLanguageStore((state) => state.setLanguage);
  const searchParams = useSearchParams();

  useEffect(() => {
    // An explicit ?lang= in the URL is applied by the page that reads it
    // (e.g. LandingHero); never race that with browser-locale detection.
    if (isLanguage(searchParams.get("lang"))) return;
    if (!explicit && typeof navigator !== "undefined") {
      const detected = detectLanguage(navigator.language);
      setLanguage(detected, false);
    }
  }, [explicit, setLanguage, searchParams]);

  if (compact) {
    const currentIndex = LANGUAGES.indexOf(language);
    const nextLanguage = LANGUAGES[(currentIndex + 1) % LANGUAGES.length];
    return (
      <button
        type="button"
        onClick={() => setLanguage(nextLanguage, true)}
        aria-label={`Language: ${LANGUAGE_SHORT[language]}. Switch to ${LANGUAGE_SHORT[nextLanguage]}`}
        className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-chrome/20 bg-rail/60 px-2 text-xs font-bold text-chrome focus:outline-none focus:ring-2 focus:ring-chrome ${className}`}
      >
        {LANGUAGE_SHORT[language]}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="Language selection"
      className={`inline-flex items-center rounded-full border border-chrome/20 bg-rail/60 p-0.5 ${className}`}
    >
      {LANGUAGES.map((lang: Language) => {
        const isSelected = language === lang;
        return (
          <button
            key={lang}
            type="button"
            aria-pressed={isSelected}
            onClick={() => setLanguage(lang, true)}
            className={`min-h-11 min-w-11 rounded-full px-3 text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-chrome ${
              isSelected
                ? "bg-surface text-rail shadow-sm"
                : "text-chrome hover:bg-chrome/10"
            }`}
          >
            {LANGUAGE_SHORT[lang]}
          </button>
        );
      })}
    </div>
  );
}
