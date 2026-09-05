// Interface strings in three languages. Pure module: safe in route handlers and server components.
// Dictionaries are split by area so different packages own different files:
//   common.ts  — chrome, navigation, shared words (orchestrator)
//   landing.ts — landing page (package F2)
//   planner.ts — planner screen, questions the gate asks, glossary (package F1)
// Keys are namespaced (`landing.headline`, `ask.from`) so the files never collide.
// Hindi and Gujarati copy is reviewed by native speakers before release.
import type { Language } from "@/lib/language";
import { common } from "./common";
import { landing } from "./landing";
import { planner } from "./planner";
import { agent } from "./agent";

export type Dictionary = Record<string, string>;
export type AreaDictionaries = Record<Language, Dictionary>;

const dictionaries: AreaDictionaries = {
  en: { ...common.en, ...landing.en, ...planner.en, ...agent.en },
  hi: { ...common.hi, ...landing.hi, ...planner.hi, ...agent.hi },
  gu: { ...common.gu, ...landing.gu, ...planner.gu, ...agent.gu },
};

export type TranslateParams = Record<string, string | number>;

/** Look up `key` in `language`, falling back to English, then to the key itself. `{name}` placeholders are interpolated. */
export function t(language: Language, key: string, params?: TranslateParams): string {
  const raw = dictionaries[language]?.[key] ?? dictionaries.en[key] ?? key;
  if (!params) return raw;
  return raw.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

export function hasKey(language: Language, key: string): boolean {
  return key in dictionaries[language];
}

/** Keys defined in English but missing in another language — used by a test and the copy-review checklist. */
export function missingKeys(language: Language): string[] {
  return Object.keys(dictionaries.en).filter((key) => !(key in dictionaries[language]));
}
