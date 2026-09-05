#!/usr/bin/env python3
"""Build the committed station alias catalog from the planner train seed."""
import argparse
import json
from pathlib import Path


# City seeds are product vocabulary, not an inference from a train's terminal.
# Native-speaker review is expected for the Hindi/Gujarati display labels.
CITIES = {
    "Delhi": {
        "NDLS": ("New Delhi", "नई दिल्ली", "નવી દિલ્હી"),
        "NZM": ("Hazrat Nizamuddin", "हज़रत निज़ामुद्दीन", "હઝરત નિઝામુદ્દીન"),
        "ANVT": ("Anand Vihar Terminal", "आनंद विहार टर्मिनल", "આનંદ વિહાર ટર્મિનલ"),
        "DLI": ("Old Delhi", "पुरानी दिल्ली", "જૂની દિલ્હી"),
    },
    "Mumbai": {
        "CSMT": ("Chhatrapati Shivaji Maharaj Terminus", "छत्रपति शिवाजी महाराज टर्मिनस", "છત્રપતિ શિવાજી મહારાજ ટર્મિનસ"),
        "BCT": ("Mumbai Central", "मुंबई सेंट्रल", "મુંબઈ સેન્ટ્રલ"),
        "LTT": ("Lokmanya Tilak Terminus", "लोकमान्य तिलक टर्मिनस", "લોકમાન્ય તિલક ટર્મિનસ"),
        "BDTS": ("Bandra Terminus", "बांद्रा टर्मिनस", "બાંદ્રા ટર્મિનસ"),
        "DR": ("Dadar", "दादर", "દાદર"),
    },
    "Surat": {
        "ST": ("Surat", "सूरत", "સુરત"), "UDN": ("Udhna", "उधना", "ઉધના"),
    },
    "Ahmedabad": {
        "ADI": ("Ahmedabad Junction", "अहमदाबाद जंक्शन", "અમદાવાદ જંક્શન"),
        "SBIB": ("Sabarmati", "साबरमती", "સાબરમતી"),
    },
    "Patna": {
        "PNBE": ("Patna Junction", "पटना जंक्शन", "પટના જંક્શન"),
        "PPTA": ("Patliputra", "पाटलिपुत्र", "પાટલિપુત્ર"),
        "RJPB": ("Rajendra Nagar Bihar", "राजेंद्र नगर बिहार", "રાજેન્દ્ર નગર બિહાર"),
        "DNR": ("Danapur", "दानापुर", "દાનાપુર"),
    },
    "Bengaluru": {
        "SBC": ("KSR Bengaluru", "केएसआर बेंगलुरु", "કેએસઆર બેંગલુરુ"),
        "YPR": ("Yesvantpur Junction", "यशवंतपुर जंक्शन", "યશવંતપુર જંક્શન"),
        "BNC": ("Bengaluru Cantonment", "बेंगलुरु छावनी", "બેંગલુરુ કૅન્ટોનમેન્ટ"),
        "KJM": ("Krishnarajapuram", "कृष्णराजपुरम", "કૃષ્ણરાજપુરમ"),
    },
    "Chennai": {
        "MAS": ("Chennai Central", "चेन्नई सेंट्रल", "ચેન્નઈ સેન્ટ્રલ"),
        "MS": ("Chennai Egmore", "चेन्नई एग्मोर", "ચેન્નઈ એગમોર"),
        "TBM": ("Tambaram", "तांबरम", "તાંબરમ"),
    },
    "Kolkata": {
        "HWH": ("Howrah Junction", "हावड़ा जंक्शन", "હાવડા જંક્શન"),
        "SDAH": ("Sealdah", "सियालदह", "સિયાલદહ"),
        "KOAA": ("Kolkata Terminal", "कोलकाता टर्मिनल", "કોલકાતા ટર્મિનલ"),
    },
    "Prayagraj": {
        "ALD": ("Prayagraj Jn", "प्रयागराज जंक्शन", "પ્રયાગરાજ જંક્શન"),
    },
}
CITY_ALIASES = {
    "Delhi": ["दिल्ली", "દિલ્હી"],
    "Mumbai": ["Bombay", "मुंबई", "મુંબઈ"],
    "Surat": ["सूरत", "સુરત"],
    "Ahmedabad": ["अहमदाबाद", "અમદાવાદ"],
    "Patna": ["पटना", "પટના"],
    "Bengaluru": ["Bangalore", "बेंगलुरु", "બેંગલુરુ"],
    "Chennai": ["Madras", "चेन्नई", "ચેન્નઈ"],
    "Kolkata": ["Calcutta", "कोलकाता", "કોલકાતા"],
    "Lucknow": ["लखनऊ", "લખનૌ"],
    "Vadodara": ["वडोदरा", "વડોદરા", "Baroda"],
    "Bhagalpur": ["भागलपुर", "ભાગલપુર"],
    "Okha": ["ओखा", "ઓખા"],
    "Prayagraj": ["Prayagraj", "Allahabad", "Allahabad Jn", "Prayag", "इलाहाबाद", "प्रयागराज", "અલાહાબાદ", "પ્રયાગરાજ"],
}

METRO_STATIONS = {
    "Mumbai": ["BCT", "BDTS", "DR", "DDR", "BVI", "LTT", "CSMT", "ADH", "BA", "KYN", "TNA"],
    "Delhi": ["NDLS", "NZM", "DLI", "ANVT", "DEE", "SZM"],
    "Patna": ["PNBE", "PPTA", "RJPB", "DNR", "PNC"],
    "Ahmedabad": ["ADI", "SBIB", "MAN", "ASV"],
    "Bengaluru": ["SBC", "YPR", "BNC", "KJM", "BAND"],
    "Chennai": ["MAS", "MS", "TBM", "PER", "MSB"],
    "Lucknow": ["LKO", "LJN"],
    "Surat": ["ST", "UDN"],
    "Vadodara": ["BRC"],
    "Bhagalpur": ["BGP"],
    "Okha": ["OKHA"],
    "Prayagraj": ["ALD"],
}


def add_station(stations, code, name, name_hi="", name_gu="", city="", aliases=()):
    code = code.upper().strip()
    city_names = {c: n for entries in CITIES.values() for c, (n, *_) in entries.items()}
    current = stations.get(code, {"code": code, "name": name, "nameHi": "", "nameGu": "", "city": "", "aliases": []})
    if code in city_names:
        current["name"] = city_names[code]
    elif name:
        current["name"] = name
    current["nameHi"] = name_hi or current["nameHi"]
    current["nameGu"] = name_gu or current["nameGu"]
    current["city"] = city or current["city"]
    values = [code, current["name"], current["nameHi"], current["nameGu"], *aliases]
    for value in values:
        if value and value not in current["aliases"]:
            current["aliases"].append(value)
    stations[code] = current


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--trains", default="backend/testdata/trains-planner")
    parser.add_argument("--out", default="backend/testdata/stations/aliases.json")
    args = parser.parse_args()

    output = Path(args.out)
    stations = {}
    if output.exists():
        existing = json.loads(output.read_text(encoding="utf-8"))
        for s in existing.get("stations", []):
            stations[s["code"]] = s

    city_names = {code: name for entries in CITIES.values() for code, (name, *_) in entries.items()}
    for path in sorted(Path(args.trains).glob("*.json")):
        train = json.loads(path.read_text(encoding="utf-8"))
        for stop in train["stops"]:
            stop_name = city_names.get(stop["code"], stop["name"])
            add_station(stations, stop["code"], stop_name)

    cities = {}
    for city, entries in CITIES.items():
        cities[city] = sorted(entries)
        for code, (name, name_hi, name_gu) in entries.items():
            add_station(stations, code, name, name_hi, name_gu, city, [city, *CITY_ALIASES.get(city, [])])

    for city, codes in METRO_STATIONS.items():
        for code in codes:
            if code in stations:
                add_station(
                    stations,
                    code,
                    stations[code].get("name", ""),
                    city=city,
                    aliases=[city, *CITY_ALIASES.get(city, [])],
                )

    result = {"stations": [stations[code] for code in sorted(stations)], "cities": cities}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {len(result['stations'])} stations to {output}")


if __name__ == "__main__":
    main()
