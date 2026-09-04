import type { StationHit } from "../schemas";

export const STATION_FIXTURES: readonly StationHit[] = [
  // Delhi group
  {
    code: "NDLS",
    name: "New Delhi",
    nameHi: "नई दिल्ली",
    nameGu: "નવી દિલ્હી",
    city: "Delhi",
    aliases: ["New Delhi", "नई दिल्ली", "નવી દિલ્હી", "Delhi", "Dilli", "New Delhi Railway Station"],
  },
  {
    code: "NZM",
    name: "Hazrat Nizamuddin",
    nameHi: "हज़रत निज़ामुद्दीन",
    nameGu: "હઝરત નિઝામુદ્દીન",
    city: "Delhi",
    aliases: ["Hazrat Nizamuddin", "Nizamuddin", "हज़रत निज़ामुद्दीन", "निज़ामुद्दीन", "હઝરત નિઝામુદ્દીન"],
  },
  {
    code: "ANVT",
    name: "Anand Vihar Terminal",
    nameHi: "आनंद विहार टर्मिनल",
    nameGu: "આનંદ વિહાર ટર્મિનલ",
    city: "Delhi",
    aliases: ["Anand Vihar", "Anand Vihar Terminal", "आनंद विहार", "આનંદ વિહાર"],
  },
  {
    code: "DLI",
    name: "Old Delhi",
    nameHi: "पुरानी दिल्ली",
    nameGu: "જૂની દિલ્હી",
    city: "Delhi",
    aliases: ["Old Delhi", "Delhi Junction", "पुरानी दिल्ली", "दिल्ली जंक्शन", "જૂની દિલ્હી"],
  },

  // Patna group
  {
    code: "PNBE",
    name: "Patna Junction",
    nameHi: "पटना जंक्शन",
    nameGu: "પટના જંકશન",
    city: "Patna",
    aliases: ["Patna", "Patna Junction", "पटना", "पटना जंक्शन", "પટના", "પટના જંકશન"],
  },
  {
    code: "RJPB",
    name: "Rajendra Nagar Terminal",
    nameHi: "राजेन्द्र नगर टर्मिनल",
    nameGu: "રાજેન્દ્ર નગર ટર્મિનલ",
    city: "Patna",
    aliases: ["Rajendra Nagar", "Rajendra Nagar Terminal", "राजेन्द्र नगर", "રાજેન્દ્ર નગર"],
  },
  {
    code: "PPTA",
    name: "Patliputra Junction",
    nameHi: "पाटलिपुत्र जंक्शन",
    nameGu: "પાટલિપુત્ર જંકશન",
    city: "Patna",
    aliases: ["Patliputra", "Patliputra Junction", "पाटलिपुत्र", "પાટલિપુત્ર"],
  },
  {
    code: "DNR",
    name: "Danapur",
    nameHi: "दानापुर",
    nameGu: "દાનાપુર",
    city: "Patna",
    aliases: ["Danapur", "दानापुर", "દાનાપુર"],
  },

  // Ahmedabad group
  {
    code: "ADI",
    name: "Ahmedabad Junction",
    nameHi: "अहमदाबाद जंक्शन",
    nameGu: "અમદાવાદ જંકશન",
    city: "Ahmedabad",
    aliases: ["Ahmedabad", "Ahmdabad", "Amdavad", "Ahmedabad Junction", "अहमदाबाद", "અમદાવાદ", "અમદાવાદ જંકશન"],
  },
  {
    code: "SBIB",
    name: "Sabarmati BG",
    nameHi: "साबरमती",
    nameGu: "સાબરમતી",
    city: "Ahmedabad",
    aliases: ["Sabarmati", "Sabarmati Junction", "साबरमती", "સાબરમતી"],
  },

  // Mumbai group
  {
    code: "BCT",
    name: "Mumbai Central",
    nameHi: "मुंबई सेंट्रल",
    nameGu: "મુંબઈ સેન્ટ્રલ",
    city: "Mumbai",
    aliases: ["Mumbai Central", "Bombay Central", "मुंबई सेंट्रल", "મુંબઈ સેન્ટ્રલ", "Bombay"],
  },
  {
    code: "BDTS",
    name: "Bandra Terminus",
    nameHi: "बांद्रा टर्मिनस",
    nameGu: "બાંદ્રા ટર્મિનસ",
    city: "Mumbai",
    aliases: ["Bandra", "Bandra Terminus", "बांद्रा", "બાંદ્રા"],
  },
  {
    code: "CSMT",
    name: "Chhatrapati Shivaji Maharaj Terminus",
    nameHi: "छत्रपति शिवाजी महाराज टर्मिनस",
    nameGu: "છત્રપતિ શિવાજી મહારાજ ટર્મિનસ",
    city: "Mumbai",
    aliases: ["CSMT", "CST", "VT", "Victoria Terminus", "छत्रपति शिवाजी महाराज टर्मिनस", "Bombay VT"],
  },
  {
    code: "LTT",
    name: "Lokmanya Tilak Terminus",
    nameHi: "लोकमान्य तिलक टर्मिनस",
    nameGu: "લોકમાન્ય તિલક ટર્મિનસ",
    city: "Mumbai",
    aliases: ["Lokmanya Tilak", "Kurla Terminus", "लोकमान्य तिलक", "લોકમાન્ય તિલક", "Kurla"],
  },
  {
    code: "DR",
    name: "Dadar Central",
    nameHi: "दादर",
    nameGu: "દાદર",
    city: "Mumbai",
    aliases: ["Dadar", "दादर", "દાદર"],
  },
  {
    code: "DDR",
    name: "Mumbai Dadar West",
    nameHi: "दादर पश्चिम",
    nameGu: "દાદર પશ્ચિમ",
    city: "Mumbai",
    aliases: ["DDR", "Mumbai Dadar West", "Dadar West"],
  },

  // Bengaluru group
  {
    code: "SBC",
    name: "KSR Bengaluru",
    nameHi: "केएसआर बेंगलुरु",
    nameGu: "કેએસઆર બેંગલુરુ",
    city: "Bengaluru",
    aliases: ["Bengaluru", "Bangalore", "Bangalore City", "Majestic", "KSR Bengaluru", "बेंगलुरु", "બેંગલુરુ"],
  },
  {
    code: "YPR",
    name: "Yesvantpur Junction",
    nameHi: "यशवंतपुर जंक्शन",
    nameGu: "યશવંતપુર જંકશન",
    city: "Bengaluru",
    aliases: ["Yesvantpur", "Yeshwantpur", "यशवंतपुर", "યશવંતપુર"],
  },

  // Chennai group
  {
    code: "MAS",
    name: "MGR Chennai Central",
    nameHi: "चेन्नई सेंट्रल",
    nameGu: "ચેન્નાઈ સેન્ટ્રલ",
    city: "Chennai",
    aliases: ["Chennai", "Chennai Central", "Madras", "Madras Central", "चेन्नई", "ચેન્નાઈ"],
  },
  {
    code: "MS",
    name: "Chennai Egmore",
    nameHi: "चेन्नई एग्मोर",
    nameGu: "ચેન્નાઈ એગ્મોર",
    city: "Chennai",
    aliases: ["Chennai Egmore", "Egmore", "चेन्नई एग्मोर", "ચેન્નાઈ એગ્મોર"],
  },

  // Other individual stations
  {
    code: "ST",
    name: "Surat",
    nameHi: "सूरत",
    nameGu: "સુરત",
    city: "Surat",
    aliases: ["Surat", "सूरत", "સુરત"],
  },
  {
    code: "BRC",
    name: "Vadodara Junction",
    nameHi: "वडोदरा जंक्शन",
    nameGu: "વડોદરા જંકશન",
    city: "Vadodara",
    aliases: ["Vadodara", "Baroda", "वडोदरा", "વડોદરા"],
  },
  {
    code: "LKO",
    name: "Lucknow Charbagh",
    nameHi: "लखनऊ चारबाग",
    nameGu: "લખનૌ ચારબાગ",
    city: "Lucknow",
    aliases: ["Lucknow", "Charbagh", "लखनऊ", "લખનૌ"],
  },
  {
    code: "BGP",
    name: "Bhagalpur Junction",
    nameHi: "भागलपुर जंक्शन",
    nameGu: "ભાગલપુર જંકશન",
    city: "Bhagalpur",
    aliases: ["Bhagalpur", "भागलपुर", "ભાગલપુર"],
  },
];

export const CITY_MAP: Record<string, string[]> = {
  delhi: ["NDLS", "NZM", "ANVT", "DLI"],
  दिल्ली: ["NDLS", "NZM", "ANVT", "DLI"],
  દિલ્હી: ["NDLS", "NZM", "ANVT", "DLI"],

  mumbai: ["CSMT", "BCT", "LTT", "BDTS", "DR", "DDR"],
  bombay: ["CSMT", "BCT", "LTT", "BDTS", "DR", "DDR"],
  मुंबई: ["CSMT", "BCT", "LTT", "BDTS", "DR", "DDR"],
  મુંબઈ: ["CSMT", "BCT", "LTT", "BDTS", "DR", "DDR"],

  patna: ["PNBE", "PPTA", "RJPB", "DNR"],
  पटना: ["PNBE", "PPTA", "RJPB", "DNR"],
  પટના: ["PNBE", "PPTA", "RJPB", "DNR"],

  ahmedabad: ["ADI", "SBIB"],
  ahmdabad: ["ADI", "SBIB"],
  amdavad: ["ADI", "SBIB"],
  अहमदाबाद: ["ADI", "SBIB"],
  અમદાવાદ: ["ADI", "SBIB"],

  bengaluru: ["SBC", "YPR"],
  bangalore: ["SBC", "YPR"],
  banglore: ["SBC", "YPR"],
  बेंगलुरु: ["SBC", "YPR"],
  બેંગલુરુ: ["SBC", "YPR"],

  chennai: ["MAS", "MS"],
  madras: ["MAS", "MS"],
  चेन्नई: ["MAS", "MS"],
  ચેન્નઈ: ["MAS", "MS"],

  lucknow: ["LKO"],
  लखनऊ: ["LKO"],
  લખનૌ: ["LKO"],

  surat: ["ST"],
  सूरत: ["ST"],
  સુરત: ["ST"],

  vadodara: ["BRC"],
  baroda: ["BRC"],
  वडोदरा: ["BRC"],
  વડોદરા: ["BRC"],

  bhagalpur: ["BGP"],
  भागलपुर: ["BGP"],
  ભાગલપુર: ["BGP"],
};

/**
 * Fixture StationResolver implementation for testing.
 */
export async function resolveStation(query: string): Promise<StationHit[]> {
  if (!query || !query.trim()) return [];
  const q = query.trim().toLowerCase();

  // 1. Exact station code match
  const exactCode = STATION_FIXTURES.find((s) => s.code.toLowerCase() === q);
  if (exactCode) {
    return [exactCode];
  }

  // 2. City group match
  const cityCodes = CITY_MAP[q];
  if (cityCodes) {
    return cityCodes
      .map((code) => STATION_FIXTURES.find((s) => s.code === code))
      .filter((s): s is StationHit => Boolean(s));
  }

  // 3. Name or alias match
  const hits: StationHit[] = [];
  for (const station of STATION_FIXTURES) {
    const names = [
      station.name.toLowerCase(),
      station.nameHi?.toLowerCase(),
      station.nameGu?.toLowerCase(),
      station.city?.toLowerCase(),
      ...(station.aliases?.map((a) => a.toLowerCase()) ?? []),
    ].filter((n): n is string => Boolean(n));

    if (names.some((n) => n === q || n.includes(q) || q.includes(n))) {
      hits.push(station);
    }
  }

  return hits;
}
