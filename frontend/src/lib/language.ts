import { create } from "zustand";
import { persist } from "zustand/middleware";

export const LANGUAGES = ["en", "hi", "gu"] as const;
export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<Language, string> = { en: "English", hi: "हिंदी", gu: "ગુજરાતી" };
export const LANGUAGE_SHORT: Record<Language, string> = { en: "EN", hi: "HI", gu: "GU" };

/** Best guess from a BCP-47 tag (navigator.language). Falls back to English. */
export function detectLanguage(tag: string | undefined | null): Language {
  const lower = (tag ?? "").toLowerCase();
  if (lower.startsWith("hi")) return "hi";
  if (lower.startsWith("gu")) return "gu";
  return "en";
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

interface LanguageState {
  language: Language;
  /** True once the person picked a language explicitly (pill or planner); auto-detect stops then. */
  explicit: boolean;
  setLanguage: (language: Language, explicit?: boolean) => void;
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({
      language: "en",
      explicit: false,
      setLanguage: (language, explicit = true) => set({ language, explicit }),
    }),
    { name: "platform-10-language" },
  ),
);
