"use client";

import { useCallback } from "react";
import { useLanguageStore } from "@/lib/language";
import { t, type TranslateParams } from "./index";

/** Client hook: translate with the current language from the language store. */
export function useT() {
  const language = useLanguageStore((state) => state.language);
  return useCallback((key: string, params?: TranslateParams) => t(language, key, params), [language]);
}

export function useLanguage() {
  return useLanguageStore((state) => state.language);
}
