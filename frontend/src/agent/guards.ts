import type {
  ClassCode,
  Extraction,
  Language,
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
  action: "ask" | "confirm" | "search";
  questionKey?: "ask.from" | "ask.to" | "ask.classCode";
  noteKey?: "note.otherDay";
}

export interface GateDependencies {
  now: number;
  language: Language;
  resolveStation(query: string): Promise<StationHit[]>;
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

/**
 * Resolves a station slot using the provided resolveStation dependency.
 * - Exact code match wins (code + confidence 1)
 * - Single hit -> code + confidence 1
 * - Query (normalised) names a city in CITY_PRIMARY -> code = that primary, candidates = the other hits' codes, confidence 0.9
 * - Multiple hits sharing one city (ignoring hits without city) -> code = CITY_PRIMARY[city] if listed in hits else the first hit, confidence 0.8
 * - Otherwise unresolved
 */
async function resolveStationSlot(
  query: string | null | undefined,
  previousSlot: StationSlot | undefined,
  resolveStation: (query: string) => Promise<StationHit[]>,
): Promise<StationSlot | undefined> {
  if (!query || !query.trim()) {
    return previousSlot;
  }

  const q = query.trim();
  const hits = await resolveStation(q);

  if (hits.length === 0) {
    return {
      query: q,
      code: undefined,
      candidates: [],
      confidence: 0,
    };
  }

  // 1. Exact code match
  const exact = hits.find((h) => h.code.toUpperCase() === q.toUpperCase());
  if (exact) {
    return {
      query: q,
      code: exact.code,
      candidates: [exact.code],
      confidence: 1,
    };
  }

  // 2. Single hit
  if (hits.length === 1) {
    return {
      query: q,
      code: hits[0].code,
      candidates: [hits[0].code],
      confidence: 1,
    };
  }

  const normQuery = q.toLowerCase();

  // 3. Query (normalised) names a city in CITY_PRIMARY -> code = that primary, candidates = the other hits' codes, confidence 0.9
  const primaryFromQuery = CITY_PRIMARY[normQuery];
  if (primaryFromQuery) {
    const otherCandidates = hits.map((h) => h.code).filter((c) => c !== primaryFromQuery);
    return {
      query: q,
      code: primaryFromQuery,
      candidates: otherCandidates.length > 0 ? otherCandidates : hits.map((h) => h.code),
      confidence: 0.9,
    };
  }

  // 4. Hits share one city ignoring hits without a city -> code = CITY_PRIMARY[city] if listed in hits else the first hit, confidence 0.8
  const hitsWithCity = hits.filter((h) => h.city && h.city.trim());
  if (hitsWithCity.length > 0) {
    const firstCity = hitsWithCity[0].city!.trim().toLowerCase();
    const sharesCity = hitsWithCity.every((h) => h.city?.trim().toLowerCase() === firstCity);
    if (sharesCity) {
      const primaryCode = CITY_PRIMARY[firstCity];
      const primaryInHits = primaryCode ? hits.find((h) => h.code === primaryCode) : undefined;
      const code = primaryInHits ? primaryInHits.code : hits[0].code;
      return {
        query: q,
        code,
        candidates: hits.map((h) => h.code),
        confidence: 0.8,
      };
    }
  }

  // 5. Otherwise unresolved
  return {
    query: q,
    code: undefined,
    candidates: hits.map((h) => h.code),
    confidence: 0.4,
  };
}

/**
 * Merges newly extracted slots over previous slots, enforces business rules
 * (journey date locked to tomorrow in Asia/Kolkata, ask-never-guess gate,
 * passenger clamp 1-4, quota default TQ), and determines next action (ask/confirm/search).
 */
export async function applyGate(
  extracted: Extraction,
  previous: Slots | undefined,
  deps: GateDependencies,
): Promise<GateResult> {
  const tomorrowIso = journeyDate(deps.now);
  const label = journeyLabel(tomorrowIso, deps.language);

  // 1. Resolve date
  let requested = previous?.date?.requested;
  if (extracted.dateText && extracted.dateText.trim()) {
    const mention = resolveMentionedDate(extracted.dateText, deps.now, deps.language);
    if (mention) {
      if (mention.iso && mention.iso === tomorrowIso) {
        // User asked for tomorrow; no requested override needed
        requested = undefined;
      } else {
        requested = { text: mention.text, iso: mention.iso };
      }
    }
  }

  const noteKey = requested ? "note.otherDay" : undefined;

  // 2. Resolve stations
  const fromSlot = await resolveStationSlot(extracted.from, previous?.from, deps.resolveStation);
  const toSlot = await resolveStationSlot(extracted.to, previous?.to, deps.resolveStation);

  // 3. Class code
  const classCode: ClassCode | undefined = extracted.classCode ?? previous?.classCode;

  // 4. Passengers (default 1, clamp 1-4)
  const rawPax = extracted.passengers ?? previous?.passengers ?? 1;
  const passengers = Math.min(4, Math.max(1, Math.floor(rawPax)));

  // 5. Quota (default "TQ")
  const quota = extracted.quota ?? previous?.quota ?? "TQ";

  // 6. Preferences
  let preferences: Preferences | undefined = undefined;
  const departAfter = extracted.departAfter ?? previous?.preferences?.departAfter;
  const departBefore = extracted.departBefore ?? previous?.preferences?.departBefore;
  const avoidSpecial = extracted.avoidSpecial ?? previous?.preferences?.avoidSpecial;

  if (departAfter || departBefore || avoidSpecial !== undefined) {
    preferences = {
      ...(departAfter ? { departAfter } : {}),
      ...(departBefore ? { departBefore } : {}),
      ...(avoidSpecial !== undefined && avoidSpecial !== null ? { avoidSpecial } : {}),
    };
  }

  // 7. Check required slots: from -> to -> classCode
  const missing: RequiredSlot[] = [];
  if (!fromSlot || !fromSlot.code) {
    missing.push("from");
  }
  if (!toSlot || !toSlot.code) {
    missing.push("to");
  }
  if (!classCode) {
    missing.push("classCode");
  }

  // 8. Determine action and needsConfirm
  let action: "ask" | "confirm" | "search";
  let questionKey: "ask.from" | "ask.to" | "ask.classCode" | undefined;
  let needsConfirm: boolean | undefined = undefined;

  if (missing.length > 0) {
    action = "ask";
    questionKey = `ask.${missing[0]}` as "ask.from" | "ask.to" | "ask.classCode";
    needsConfirm = false;
  } else {
    // Check if slots changed this turn or were never confirmed
    const slotsChanged =
      !previous ||
      previous.from?.code !== fromSlot?.code ||
      previous.to?.code !== toSlot?.code ||
      previous.classCode !== classCode ||
      previous.passengers !== passengers ||
      previous.quota !== quota ||
      previous.needsConfirm !== false;

    if (slotsChanged) {
      action = "confirm";
      needsConfirm = true;
    } else {
      action = "search";
      needsConfirm = false;
    }
  }

  const slotsCandidate: Slots = {
    ...(fromSlot ? { from: fromSlot } : {}),
    ...(toSlot ? { to: toSlot } : {}),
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
    ...(needsConfirm !== undefined ? { needsConfirm } : {}),
    ...(preferences ? { preferences } : {}),
  };

  const slots = SlotsSchema.parse(slotsCandidate);

  return {
    slots,
    action,
    ...(questionKey ? { questionKey } : {}),
    ...(noteKey ? { noteKey } : {}),
  };
}

/**
 * Marks slots as confirmed by the user.
 */
export function confirmSlots(slots: Slots): Slots {
  return SlotsSchema.parse({
    ...slots,
    needsConfirm: false,
  });
}
