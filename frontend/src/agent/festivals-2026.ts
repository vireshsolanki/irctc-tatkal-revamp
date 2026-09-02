export interface Festival2026 {
  id: "diwali" | "chhath" | "holi" | "durga_puja" | "pongal" | "eid";
  date: string; // Primary ISO date in 2026 (YYYY-MM-DD)
  name: {
    en: string;
    hi: string;
    gu: string;
  };
  aliases: string[];
}

export const FESTIVALS_2026: readonly Festival2026[] = [
  {
    id: "pongal",
    date: "2026-01-14",
    name: {
      en: "Pongal",
      hi: "पोंगल",
      gu: "પોંગલ",
    },
    aliases: [
      "pongal",
      "makar sankranti",
      "sankranti",
      "uttarayan",
      "uttrayan",
      "पोंगल",
      "मकर संक्रांति",
      "संक्रांति",
      "પોંગલ",
      "મકર સંક્રાંતિ",
      "ઉત્તરાયણ",
      "ઉતરાયણ",
    ],
  },
  {
    id: "holi",
    date: "2026-03-04",
    name: {
      en: "Holi",
      hi: "होली",
      gu: "હોળી",
    },
    aliases: [
      "holi",
      "dhulandi",
      "dhuleti",
      "rangwali holi",
      "होली",
      "धुलंडी",
      "रंगवाली होली",
      "હોળી",
      "ધૂળેટી",
      "ધુળેટી",
    ],
  },
  {
    id: "eid",
    date: "2026-03-20",
    name: {
      en: "Eid",
      hi: "ईद",
      gu: "ઈદ",
    },
    aliases: [
      "eid",
      "eid ul fitr",
      "eid-ul-fitr",
      "eid al-fitr",
      "ramzan eid",
      "meethi eid",
      "bakrid",
      "eid ul adha",
      "ईद",
      "ईद उल फितर",
      "मीठी ईद",
      "बकरीद",
      "ईद उल अज़हा",
      "ઈદ",
      "ઈદ ઉલ ફિત્ર",
      "બકરી ઈદ",
    ],
  },
  {
    id: "durga_puja",
    date: "2026-10-20",
    name: {
      en: "Durga Puja",
      hi: "दुर्गा पूजा",
      gu: "દુર્ગા પૂજા",
    },
    aliases: [
      "durga puja",
      "durgapuja",
      "dussehra",
      "dasara",
      "navratri",
      "vijayadashami",
      "दुर्गा पूजा",
      "दशहरा",
      "नवरात्रि",
      "विजयादशमी",
      "દુર્ગા પૂજા",
      "દશેરા",
      "નવરાત્રી",
      "વિજયાદશમી",
    ],
  },
  {
    id: "diwali",
    date: "2026-11-08",
    name: {
      en: "Diwali",
      hi: "दिवाली",
      gu: "દિવાળી",
    },
    aliases: [
      "diwali",
      "deepawali",
      "deepavali",
      "दिवाली",
      "दीपावली",
      "दीवाली",
      "દિવાળી",
      "દીવાળી",
    ],
  },
  {
    id: "chhath",
    date: "2026-11-15",
    name: {
      en: "Chhath",
      hi: "छठ",
      gu: "છઠ",
    },
    aliases: [
      "chhath",
      "chhath puja",
      "chhat puja",
      "छठ",
      "छठ पूजा",
      "છઠ",
      "છઠ પૂજા",
    ],
  },
] as const;

/**
 * Normalizes text for matching festival names.
 */
function normalizeQuery(text: string): string {
  return text.trim().toLowerCase();
}

/**
 * Finds a matching 2026 festival by name or alias in English, Hindi, or Gujarati.
 */
export function findFestival(text: string): Festival2026 | undefined {
  const norm = normalizeQuery(text);
  if (!norm) return undefined;

  for (const fest of FESTIVALS_2026) {
    if (
      fest.id === norm ||
      fest.name.en.toLowerCase() === norm ||
      fest.name.hi === norm ||
      fest.name.gu === norm
    ) {
      return fest;
    }
    for (const alias of fest.aliases) {
      if (alias.toLowerCase() === norm) {
        return fest;
      }
    }
  }

  // Substring match for phrases like "diwali par", "होली में"
  for (const fest of FESTIVALS_2026) {
    for (const alias of fest.aliases) {
      const aliasNorm = alias.toLowerCase();
      // Match whole word or token
      const regex = new RegExp(`(^|\\b|\\s)${aliasNorm}(\\b|\\s|$)`, "i");
      if (regex.test(norm)) {
        return fest;
      }
    }
  }

  return undefined;
}

/**
 * Returns the ISO date (YYYY-MM-DD) for a recognized festival name, or undefined.
 */
export function getFestivalDate(text: string): string | undefined {
  return findFestival(text)?.date;
}
