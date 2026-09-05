import type {
  ClassCode,
  Language,
  PlanRequest,
  Preferences,
  RequiredSlot,
  Slots,
  StationHit,
  StationSlot,
} from "./schemas";
import { SlotsSchema } from "./schemas";
import { journeyDate, journeyLabel } from "./journey-date";
import { resolveMentionedDate } from "./dates";

export interface GateResult {
  slots: Slots;
  action: "ask" | "search";
  questionKey?: "ask.from" | "ask.to";
  noteKey?: "note.otherDay";
  stations: { from?: StationHit; to?: StationHit };
}

export interface GateDependencies {
  now: number;
  language: Language;
  resolveStation(query: string): Promise<StationHit[]>;
  userTexts: string[];
}

export const CITY_PRIMARY: Record<string, string> = {
  mumbai: "BCT",
  delhi: "NDLS",
  "new delhi": "NDLS",
  patna: "PNBE",
  ahmedabad: "ADI",
  bengaluru: "SBC",
  bangalore: "SBC",
  chennai: "MAS",
  lucknow: "LKO",
  surat: "ST",
  vadodara: "BRC",
  bhagalpur: "BGP",
  kolkata: "HWH",
  calcutta: "HWH",
  prayagraj: "ALD",
  "prayagraj jn": "ALD",
  allahabad: "ALD",

  // Hindi/Gujarati spellings
  मुंबई: "BCT",
  મુંબઈ: "BCT",
  दिल्ली: "NDLS",
  "नई दिल्ली": "NDLS",
  દિલ્હી: "NDLS",
  "નવી દિલ્હી": "NDLS",
  पटना: "PNBE",
  પટના: "PNBE",
  अहमदाबाद: "ADI",
  અમદાવાદ: "ADI",
  बेंगलुरु: "SBC",
  બેંગલુરુ: "SBC",
  चेन्नई: "MAS",
  ચેન્નઈ: "MAS",
  लखनऊ: "LKO",
  લખનૌ: "LKO",
  सूरत: "ST",
  સુરત: "ST",
  कोलकाता: "HWH",
  કોલકાતા: "HWH",

  // English aliases
  bombay: "BCT",
  banglore: "SBC",
  ahmdabad: "ADI",
};

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesUnicodeBoundary(text: string, token: string): boolean {
  const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegex(token)}(?=[^\\p{L}\\p{N}]|$)`, "iu");
  return pattern.test(text);
}

export function mentionedByUser(query: string, hits: StationHit[], userTexts: string[]): boolean {
  if (!userTexts || userTexts.length === 0) return false;
  const joinedText = userTexts
    .map((t) => (t ?? "").normalize("NFC").toLowerCase())
    .join(" ");
  if (!joinedText.trim()) return false;

  const normQuery = (query ?? "").normalize("NFC").toLowerCase().trim();

  // Condition B: first 5 letters of hit name/city appear in text (covers "Prayag")
  for (const hit of hits) {
    if (hit.name) {
      const normName = hit.name.normalize("NFC").toLowerCase();
      if (normName.length >= 5 && joinedText.includes(normName.slice(0, 5))) {
        return true;
      }
    }
    if (hit.city) {
      const normCity = hit.city.normalize("NFC").toLowerCase();
      if (normCity.length >= 5 && joinedText.includes(normCity.slice(0, 5))) {
        return true;
      }
    }
  }

  // Condition C: code matches exactly (case-insensitive)
  for (const hit of hits) {
    if (hit.code) {
      const normCode = hit.code.normalize("NFC").toLowerCase();
      if (matchesUnicodeBoundary(joinedText, normCode)) {
        return true;
      }
    }
  }

  // Condition A: candidate of length >= 3 matches with Unicode word-boundary regex
  const candidates = new Set<string>();
  if (normQuery) candidates.add(normQuery);
  for (const hit of hits) {
    if (hit.code) candidates.add(hit.code.normalize("NFC").toLowerCase());
    if (hit.name) candidates.add(hit.name.normalize("NFC").toLowerCase());
    if (hit.nameHi) candidates.add(hit.nameHi.normalize("NFC").toLowerCase());
    if (hit.nameGu) candidates.add(hit.nameGu.normalize("NFC").toLowerCase());
    if (hit.city) candidates.add(hit.city.normalize("NFC").toLowerCase());
    if (hit.aliases) {
      for (const a of hit.aliases) {
        if (a) candidates.add(a.normalize("NFC").toLowerCase());
      }
    }
  }

  for (const candidate of candidates) {
    if (candidate.length >= 3 && matchesUnicodeBoundary(joinedText, candidate)) {
      return true;
    }
  }

  return false;
}

interface ResolvedStationResult {
  slot: StationSlot;
  hit?: StationHit;
  hits: StationHit[];
  fromPrevious: boolean;
}

async function resolveStationSlot(
  query: string | null | undefined,
  previousSlot: StationSlot | undefined,
  resolveStation: (query: string) => Promise<StationHit[]>,
): Promise<ResolvedStationResult> {
  if (!query || !query.trim()) {
    if (previousSlot) {
      return { slot: previousSlot, hits: [], fromPrevious: true };
    }
    return {
      slot: { query: "", code: undefined, candidates: [], confidence: 0 },
      hits: [],
      fromPrevious: false,
    };
  }

  const q = query.trim();
  const hits = await resolveStation(q);

  if (hits.length === 0) {
    return {
      slot: {
        query: q,
        code: undefined,
        candidates: [],
        confidence: 0,
      },
      hits: [],
      fromPrevious: false,
    };
  }

  // 1. Exact code match
  const exact = hits.find((h) => h.code.toUpperCase() === q.toUpperCase());
  if (exact) {
    return {
      slot: {
        query: q,
        code: exact.code,
        candidates: [exact.code],
        confidence: 1,
      },
      hit: exact,
      hits,
      fromPrevious: false,
    };
  }

  // 2. Single hit
  if (hits.length === 1) {
    return {
      slot: {
        query: q,
        code: hits[0].code,
        candidates: [hits[0].code],
        confidence: 1,
      },
      hit: hits[0],
      hits,
      fromPrevious: false,
    };
  }

  const normQuery = q.toLowerCase();

  // 3. Query (normalised) names a city in CITY_PRIMARY
  const primaryFromQuery = CITY_PRIMARY[normQuery];
  if (primaryFromQuery) {
    const otherCandidates = hits.map((h) => h.code).filter((c) => c !== primaryFromQuery);
    const chosenHit = hits.find((h) => h.code === primaryFromQuery) ?? hits[0];
    return {
      slot: {
        query: q,
        code: primaryFromQuery,
        candidates: otherCandidates.length > 0 ? otherCandidates : hits.map((h) => h.code),
        confidence: 0.9,
      },
      hit: chosenHit,
      hits,
      fromPrevious: false,
    };
  }

  // 4. Hits share one city
  const hitsWithCity = hits.filter((h) => h.city && h.city.trim());
  if (hitsWithCity.length > 0) {
    const firstCity = hitsWithCity[0].city!.trim().toLowerCase();
    const sharesCity = hitsWithCity.every((h) => h.city?.trim().toLowerCase() === firstCity);
    if (sharesCity) {
      const primaryCode = CITY_PRIMARY[firstCity];
      const primaryInHits = primaryCode ? hits.find((h) => h.code === primaryCode) : undefined;
      const chosenHit = primaryInHits ? primaryInHits : hits[0];
      return {
        slot: {
          query: q,
          code: chosenHit.code,
          candidates: hits.map((h) => h.code),
          confidence: 0.8,
        },
        hit: chosenHit,
        hits,
        fromPrevious: false,
      };
    }
  }

  // 5. Otherwise unresolved
  return {
    slot: {
      query: q,
      code: undefined,
      candidates: hits.map((h) => h.code),
      confidence: 0.4,
    },
    hits,
    fromPrevious: false,
  };
}

export async function applyGate(
  request: Partial<PlanRequest>,
  previous: Slots | undefined,
  deps: GateDependencies,
): Promise<GateResult> {
  const tomorrowIso = journeyDate(deps.now);
  const label = journeyLabel(tomorrowIso, deps.language);

  // 1. Resolve date
  let requested = previous?.date?.requested;
  if (request.dateText && request.dateText.trim()) {
    const mention = resolveMentionedDate(request.dateText, deps.now, deps.language);
    if (mention) {
      if (mention.iso && mention.iso === tomorrowIso) {
        requested = undefined;
      } else {
        requested = { text: mention.text, iso: mention.iso };
      }
    }
  }

  const noteKey = requested ? "note.otherDay" : undefined;

  // 2. Resolve stations
  const fromRes = await resolveStationSlot(request.from, previous?.from, deps.resolveStation);
  const toRes = await resolveStationSlot(request.to, previous?.to, deps.resolveStation);

  let fromSlot: StationSlot | undefined = fromRes.slot;
  let toSlot: StationSlot | undefined = toRes.slot;
  let winningFromHit: StationHit | undefined = fromRes.hit;
  let winningToHit: StationHit | undefined = toRes.hit;

  // Mention check for station slots that came from THIS request (not carried over from previous)
  if (!fromRes.fromPrevious) {
    const fromQuery = request.from ?? "";
    const isMentioned = fromQuery.trim() !== "" && mentionedByUser(fromQuery, fromRes.hits, deps.userTexts);
    if (!isMentioned) {
      fromSlot = {
        query: fromQuery,
        code: undefined,
        candidates: fromRes.hits.map((h) => h.code),
        confidence: 0,
      };
      winningFromHit = undefined;
    }
  }

  if (!toRes.fromPrevious) {
    const toQuery = request.to ?? "";
    const isMentioned = toQuery.trim() !== "" && mentionedByUser(toQuery, toRes.hits, deps.userTexts);
    if (!isMentioned) {
      toSlot = {
        query: toQuery,
        code: undefined,
        candidates: toRes.hits.map((h) => h.code),
        confidence: 0,
      };
      winningToHit = undefined;
    }
  }

  // 3. Class code (optional)
  const classCode: ClassCode | undefined = request.classCode ?? previous?.classCode;

  // 4. Passengers (default 1, clamp 1-4)
  const rawPax = request.passengers ?? previous?.passengers ?? 1;
  const passengers = Math.min(4, Math.max(1, Math.floor(rawPax)));

  // 5. Quota (default "TQ")
  const quota = request.quota ?? previous?.quota ?? "TQ";

  // 6. Preferences
  let preferences: Preferences | undefined = undefined;
  const departAfter = request.departAfter ?? previous?.preferences?.departAfter;
  const departBefore = request.departBefore ?? previous?.preferences?.departBefore;
  const avoidSpecial = request.avoidSpecial ?? previous?.preferences?.avoidSpecial;
  const maxDelayMin = request.maxDelayMin ?? previous?.preferences?.maxDelayMin;

  if (departAfter || departBefore || avoidSpecial !== undefined || maxDelayMin !== undefined) {
    preferences = {
      ...(departAfter ? { departAfter } : {}),
      ...(departBefore ? { departBefore } : {}),
      ...(avoidSpecial !== undefined && avoidSpecial !== null ? { avoidSpecial } : {}),
      ...(maxDelayMin !== undefined && maxDelayMin !== null ? { maxDelayMin } : {}),
    };
  }

  // 7. Check required slots: only "from" and "to"
  const missing: RequiredSlot[] = [];
  if (!fromSlot || !fromSlot.code) {
    missing.push("from");
  }
  if (!toSlot || !toSlot.code) {
    missing.push("to");
  }

  // 8. Determine action
  let action: "ask" | "search";
  let questionKey: "ask.from" | "ask.to" | undefined;

  if (missing.length > 0) {
    action = "ask";
    questionKey = missing[0] === "from" ? "ask.from" : "ask.to";
  } else {
    action = "search";
  }

  const slotsCandidate: Slots = {
    ...(fromSlot && (fromSlot.code || fromSlot.query.trim()) ? { from: fromSlot } : {}),
    ...(toSlot && (toSlot.code || toSlot.query.trim()) ? { to: toSlot } : {}),
    date: {
      iso: tomorrowIso,
      label,
      locked: true,
      ...(requested ? { requested } : {}),
    },
    ...(classCode ? { classCode } : {}),
    passengers,
    quota,
    missing,
    ...(preferences ? { preferences } : {}),
  };

  const slots = SlotsSchema.parse(slotsCandidate);

  return {
    slots,
    action,
    ...(questionKey ? { questionKey } : {}),
    ...(noteKey ? { noteKey } : {}),
    stations: {
      from: winningFromHit,
      to: winningToHit,
    },
  };
}
