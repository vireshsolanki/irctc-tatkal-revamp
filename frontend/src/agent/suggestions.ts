import { t } from "@/i18n";
import type { Language, Slots } from "./schemas";

export type SuggestionOutcome = "greeting" | "chat" | "ask" | "found" | "not_found";

export function suggestionsFor(
  outcome: SuggestionOutcome,
  language: Language,
  _slots?: Slots,
): string[] {
  void _slots;
  switch (outcome) {
    case "greeting":
      return [
        t(language, "suggest.greet.1"),
        t(language, "suggest.greet.2"),
        t(language, "suggest.greet.3"),
      ];
    case "chat":
      return [
        t(language, "suggest.chat.1"),
        t(language, "suggest.chat.2"),
      ];
    case "ask":
      return [
        t(language, "suggest.ask.1"),
        t(language, "suggest.ask.2"),
      ];
    case "found":
      return [
        t(language, "suggest.results.1"),
        t(language, "suggest.results.2"),
        t(language, "suggest.results.3"),
      ];
    case "not_found":
      return [
        t(language, "summary.suggestNearby"),
        t(language, "summary.suggestQuick"),
      ];
    default:
      return [];
  }
}
