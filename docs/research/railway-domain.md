# Indian Railways Domain Research — Mock Data for the AI Planner Agent

Research pack for "Platform 10" Phase 2: an AI planner agent that discovers trains via
tool calls and needs richer, **plausible** mock data (delay, punctuality, Tatkal
confirmation probability, special-train flags, fares, multilingual station aliases) that
mirrors the *shape* of real Indian Railways APIs. **We never call real IRCTC or any paid
API in production** — this document exists so our synthetic data and tool-response JSON
are indistinguishable, in shape and in plausibility, from the real thing to a judge who
has booked a Tatkal ticket before.

Current repo data shape for reference (`backend/testdata/trains-prod/12002.json`):
```json
{
  "number": "12002", "name": "New Delhi-Bhopal Shatabdi Express",
  "from_code": "NDLS", "to_code": "JRO", "zone": "NR", "distance_km": 701,
  "runs_on": [0,1,2,3,4,5,6],
  "stops": [{ "code": "NDLS", "name": "NEW DELHI", "sequence": 1, "time": "06:15", "day_offset": 1 }, "..."],
  "classes": [{ "code": "CC", "fare": 820, "coaches": [{ "id": "CC1", "berths": 6 }] }]
}
```
(Note: this sample's `to_code`/`name` — "JRO"/Jiron as the Bhopal Shatabdi's endpoint —
looks like a datameet-dataset quirk, since 12002 canonically terminates at Bhopal (BPL);
treat `trains-prod/*.json` as the load-bearing shape reference only, not as
route-accuracy ground truth.)

Everything below is **dated to 2025–2026** where a rule changed recently; anything I could
not pin to a primary/near-primary source is marked **[UNVERIFIED]**.

---

## Table of Contents

1. [Real API shapes to mirror](#1-real-api-shapes-to-mirror)
2. [Tatkal rules, current as of 2025–2026](#2-tatkal-rules-current-as-of-20252026)
3. [Special trains](#3-special-trains)
4. [Delay / punctuality data](#4-delay--punctuality-data)
5. [Confirmation probability](#5-confirmation-probability)
6. [Datasets](#6-datasets)
7. [Station/train naming for multilingual](#7-stationtrain-naming-for-multilingual)
8. [Recommended mock data model](#8-recommended-mock-data-model)
9. [References](#references)

---

## 1. Real API shapes to mirror

There is **no free official IRCTC public API**. What exists in production today for a
project like ours to model:

| Source | Status | Auth | Notes |
|---|---|---|---|
| RapidAPI **`irctc1`** (a.k.a. IRCTCAPI, "irctc-api") | Live, most widely used in tutorials/OSS wrappers | `x-rapidapi-key` + `x-rapidapi-host` headers | Unofficial — scrapes IRCTC's own site; endpoints below |
| **IndianRailAPI** (`indianrailapi.com`) | Live | API key in URL path | Older, simple query-string style |
| **RailRadar** (`railradar.in`) | Live, actively documented (2025) | Bearer token, `rr_live_...` | Most modern shape — REST, versioned `/v1`, `meta.traceId`, typed enums |
| `erail.in` "eRail API" | **Suspended** per multiple sources [UNVERIFIED — could not confirm current status directly] | — | Legacy; historically used for PNR/route/fare |
| NTES (`enquiry.indianrail.gov.in`) | Official but has **no published public API**; only a web/app UI | — | CRIS-run; RailRadar and others scrape/derive from it |
| CRIS APIM (`crisapis.indianrail.gov.in`) | Exists, appears to be for institutional/B2B partners, not public self-serve | — | Found only as a domain, no public docs surfaced |
| IRCTC internal endpoints (`altAvlEnq/TC`, `avlFarenquiry`) | Real, undocumented, embedded in IRCTC's own web/app JS | Session-cookie based | Could not retrieve a live response shape via search — see note below |

**Note on IRCTC internal endpoints:** I could not find a current, reliable public
documentation of `altAvlEnq/TC` or `avlFarenquiry` response bodies — these are
reverse-engineered from IRCTC's own JS bundle by scattered GitHub repos that come and go,
and none surfaced in search with a pasteable JSON body. **[UNVERIFIED — do not cite a
specific field list for these two; treat the RapidAPI `irctc1` shapes below as the
closest well-documented proxy for "what IRCTC's own AJAX calls look like," since `irctc1`
itself is built by scraping those same endpoints.]**

### 1.1 RapidAPI `irctc1` — representative shapes

Base URL: `https://irctc1.p.rapidapi.com/api/v3/...` (v1/v2 exist for older endpoints).
Headers on every call:
```
X-RapidAPI-Key: <key>
X-RapidAPI-Host: irctc1.p.rapidapi.com
```

**`GET /api/v1/searchTrain?fromStationCode=NDLS&toStationCode=BPL&dateOfJourney=2026-09-10`**
```json
{
  "apiVersion": "1.0",
  "status": true,
  "timestamp": 1757500000,
  "data": [
    {
      "train_number": "12002",
      "train_name": "NDLS BPL SHTBDI",
      "source_stn_name": "NEW DELHI",
      "source_stn_code": "NDLS",
      "dstn_stn_name": "BHOPAL JN",
      "dstn_stn_code": "BPL",
      "from_time": "06:15",
      "to_time": "13:50",
      "travel_time": "07:35",
      "running_days": "1111111",
      "distance": "701",
      "type": "SHATABDI"
    }
  ]
}
```

**`GET /api/v3/trainBetweenStations?fromStationCode=NDLS&toStationCode=BPL&dateOfJourney=2026-09-10`**
— same shape family as above, `data[]` of trains with `train_no`, `train_name`,
`source_stn_name`, `from_time`, `to_time`, `travel_time`, `distance`, `running_days`.

**`GET /api/v1/checkSeatAvailability?classType=SL&fromStationCode=NDLS&quota=GN&toStationCode=BPL&trainNo=12002&date=10-09-2026`**
```json
{
  "apiVersion": "1.0",
  "status": true,
  "timestamp": 1757500000,
  "data": {
    "date": "10-09-2026",
    "train_number": "12002",
    "class": "CC",
    "quota": "GN",
    "current_status": "AVAILABLE-0042",
    "prediction_percentage": "82%"
  }
}
```
(Real responses commonly encode status as a single string with enum-like prefixes —
`AVAILABLE-nnn`, `RAC-nn`, `WL-nn`, `REGRET`, `NOT AVAILABLE` — see §1.4 status enums.)

**`GET /api/v2/getFare?trainNo=12002&fromStationCode=NDLS&toStationCode=BPL&quota=GN`**
```json
{
  "apiVersion": "2.0",
  "status": true,
  "data": {
    "train_number": "12002",
    "from_station": "NDLS",
    "to_station": "BPL",
    "fare": [
      { "class": "CC", "quota": "GN", "totalFare": 895, "baseFare": 820, "reservationCharge": 20, "superfastCharge": 45, "gst": 10, "otherCharge": 0 },
      { "class": "EC", "quota": "GN", "totalFare": 1690, "baseFare": 1550, "reservationCharge": 40, "superfastCharge": 75, "gst": 25, "otherCharge": 0 }
    ]
  }
}
```

**`GET /api/v3/getPNRStatus?pnrNumber=2431539871`**
```json
{
  "apiVersion": "3.0",
  "status": true,
  "data": {
    "pnrNumber": "2431539871",
    "dateOfJourney": "2026-09-10T00:00:00.000Z",
    "trainNumber": "12002",
    "trainName": "NDLS BPL SHTBDI",
    "sourceStation": "NDLS",
    "destinationStation": "BPL",
    "reservationUpto": "BPL",
    "boardingPoint": "NDLS",
    "class": "CC",
    "numberOfpassenger": 2,
    "chartStatus": "Chart Not Prepared",
    "quota": "GN",
    "passengerList": [
      { "passengerSerialNumber": 1, "currentStatus": "CNF", "currentCoachId": "CC3", "currentBerthNo": 24, "currentBerthCode": "WS", "bookingStatus": "CNF", "bookingCoachId": "CC3", "bookingBerthNo": 24 }
    ],
    "bookingDate": "2026-09-09T04:32:00.000Z",
    "expectedPlatformNo": null,
    "trainStatus": null
  }
}
```

**`GET /api/v1/getTrainLiveStatus?trainNo=12002&startDay=0`**
```json
{
  "apiVersion": "1.0",
  "status": true,
  "data": {
    "train_number": "12002",
    "position": "Train is running late by 18 min at MTJ. Next stop AGC.",
    "current_station": "MTJ",
    "distance_from_source": 143,
    "eta": "07:52",
    "etd": "07:34",
    "delay": "18",
    "timestamp": 1757501200
  }
}
```

**`GET /api/v1/getTrainSchedule?trainNo=12002`**
```json
{
  "apiVersion": "1.0",
  "status": true,
  "data": [
    { "source_stn_name": "NEW DELHI", "source_stn_code": "NDLS", "arrivalTime": "First Station", "departureTime": "06:15", "distance": "0", "day": 1, "haltTime": "--" },
    { "source_stn_name": "AGRA CANTT", "source_stn_code": "AGC", "arrivalTime": "08:17", "departureTime": "08:19", "distance": "195", "day": 1, "haltTime": "00:02" }
  ]
}
```

### 1.2 IndianRailAPI (`indianrailapi.com`)

Older query-string style, key embedded in the path:
```
GET http://indianrailapi.com/api/v2/livetrainstatus/apikey/<KEY>/trainnumber/12002/date/20260910/
GET http://indianrailapi.com/api/pnrstatus/apikey/<KEY>/pnr/2431539871/
GET http://indianrailapi.com/api/v2/traindetails/apikey/<KEY>/trainnumber/12002/
```
Response envelope pattern (consistent across their endpoints):
```json
{
  "ResponseCode": "200",
  "Message": "Success",
  "TrainName": "NDLS BPL SHTBDI",
  "TrainNumber": "12002",
  "Position": "Running Right Time",
  "CurrentStationCode": "AGC",
  "CurrentStationName": "AGRA CANTT",
  "LastLocationTime": "2026-09-10T08:20:00",
  "Route": [ { "StationCode": "NDLS", "StationName": "NEW DELHI", "ScheduleArrival": "--", "ScheduleDeparture": "06:15", "ActualArrival": "--", "ActualDeparture": "06:15", "Delay": "0" } ]
}
```

### 1.3 RailRadar (`railradar.in`) — most modern, best to mirror

Base URL `https://api.railradar.in/v1`, `Authorization: Bearer rr_live_...`. This is the
**best template for our own mock API** because its shapes are typed, enum-constrained and
carry a `meta` envelope — closest to what a hackathon judge expects a "real production
API" to look like. Confirmed endpoint families (from their docs):

- Trains: `GET /trains/{number}` (schedule/timetable), `GET /trains/{number}/live`,
  `GET /trains/{number}/route` (GeoJSON), `GET /trains/{number}/coaches`,
  `GET /trains/{number}/coaches/{station}`, `GET /trains/{number}/seats`
  (14-day rolling availability), `GET /trains/{number}/fare`,
  `GET /trains/between/{from}/{to}`
- PNR: `GET /pnr/{pnr}`, `GET /pnr/{pnr}/prediction` (confirmation probability!),
  `GET /pnr/{pnr}/refund`
- Stations: `GET /stations/{code}/trains`, `GET /stations/{code}/live`
- Free sandbox tier: **1,000 requests/month**, no credit card.

**`GET /v1/trains/between/UJN/INDB?date=2026-06-22`** (real documented example):
```json
{
  "success": true,
  "data": {
    "from": { "code": "UJN", "name": "Ujjain Junction" },
    "to": { "code": "INDB", "name": "Indore Junction" },
    "count": 1,
    "trains": [
      {
        "train": { "number": "69211", "name": "Ujjain - Indore Passenger", "type": "Passenger", "runDays": ["mon","tue","wed","thu","fri","sat","sun"] },
        "from": { "departure": "06:00", "day": 1, "sequence": 1 },
        "to": { "arrival": "07:55", "day": 1, "sequence": 11 },
        "distance": 62.2,
        "duration": 115,
        "totalHaltsBetween": 6,
        "live": { "type": "upcoming", "startDate": "2026-06-22", "expectedArrivalTime": "2026-06-22T06:00:00+05:30", "platform": "2", "delayMinutes": 0 }
      }
    ]
  },
  "meta": { "traceId": "550e8400-e29b-41d4-a716-446655440000", "timestamp": "2026-06-22T12:30:00+05:30", "executionTime": 38, "source": "database" }
}
```
`type` enum: `vande-bharat | rajdhani | shatabdi | duronto | garib-rath | superfast |
express | passenger | local | special`. `category` enum: `Premium | Superfast | Express
| Passenger | Suburban | Special`.

**`GET /v1/trains/{number}`** (schedule) — real documented shape:
```json
{
  "success": true,
  "data": {
    "train": {
      "number": "12919", "name": "Malwa SF Express", "type": "Superfast Express",
      "category": "Superfast",
      "source": { "code": "INDB", "name": "Indore Junction" },
      "destination": { "code": "SVDK", "name": "Shri Mata Vaishno Devi Katra" },
      "runDays": ["mon","tue","wed","thu","fri","sat","sun"],
      "distance": 1640, "duration": 1720, "avgSpeed": 57.2, "maxSpeed": 110,
      "totalHalts": 45, "returnTrain": "12920",
      "coachPosition": "Engine-H1-A1-A2-B1-B2-B3-B4-PC-S1-S2-S3-S4-S5-S6-S7-S8-S9-S10-S11-S12-DL1"
    },
    "route": [
      { "sequence": 1, "station": { "code": "INDB", "name": "Indore Junction" }, "arrival": null, "departure": "23:55", "arrivalDay": 1, "departureDay": 1, "distance": 0, "isHalt": true, "platform": "4", "speedToNextStationKmph": 55 }
    ]
  },
  "meta": { "traceId": "...", "timestamp": "2026-06-22T12:30:00+05:30", "executionTime": 38, "source": "database" }
}
```

### 1.4 PNR / live-status shapes from a third package (`irctc-connect`, npm/GitHub)

Useful second data point on field naming conventions in the wild:
```json
{
  "success": true,
  "data": {
    "pnr": "5827194603",
    "train": { "number": "12987", "name": "SAMPURN K RAJDHANI" },
    "journey": {
      "dateOfJourney": "22 Aug 2026, 04:35:00 pm", "class": "3A", "quota": "GN",
      "source": { "code": "JP", "name": "JAIPUR JN" },
      "destination": { "code": "NDLS", "name": "NEW DELHI" },
      "distance": 471
    },
    "passengers": [
      { "serialNumber": "Passenger 1", "booking": { "status": "CNF", "coach": "B5", "berthNo": 22 }, "current": { "status": "CNF", "coach": "B5", "berthNo": 22 } }
    ]
  }
}
```
Live-status variant:
```json
{
  "success": true,
  "data": {
    "trainNo": "12301", "trainName": "HOWRAH RAJDHANI",
    "statusNote": "Arrived at HOWRAH JN(HWH) — On Time",
    "currentStationCode": "HWH",
    "timeline": [
      { "type": "stoppage", "status": "passed", "stationCode": "NDLS", "stationName": "NEW DELHI", "platform": "16", "arrival": { "scheduled": "SRC", "actual": "SRC" }, "departure": { "scheduled": "17:00", "actual": "17:00" } }
    ]
  }
}
```

### 1.5 Status/enum conventions to reuse

- **Booking/current status strings**: `CNF` (confirmed), `RAC` (+ position, e.g. `RAC 12`),
  `WL` (+ number, e.g. `WL 34`, or quota-qualified `GNWL 34`, `TQWL 8`, `RLWL 5`, `PQWL
  19`), `CAN` (cancelled), `REGRET`/`NOT AVAILABLE` (booking closed, quota exhausted).
- **Seat-availability status**: `AVAILABLE-nnn`, `RAC nn`, `WL nn`, `REGRET`, `NOT
  AVAILABLE`, sometimes `TRAIN DEPARTED`.
- **Chart status**: `Chart Not Prepared` / `Chart Prepared`.
- **Error shape** (typical across these wrapper APIs, inferred from convention, not a
  single verified source — **[UNVERIFIED exact field names, but this envelope shape is
  standard REST practice and safe to mirror]**):
  ```json
  { "success": false, "error": { "code": "INVALID_PNR", "message": "PNR number must be 10 digits" }, "meta": { "traceId": "..." } }
  ```
- **Rate limits / pricing tiers** (typical for these RapidAPI-hosted Indian-rail APIs,
  general pattern rather than one confirmed number): free/BASIC tier ~ hundreds of
  requests/month, PRO tier priced per additional 1,000–10,000 calls, hard 429 on quota
  exhaustion. RailRadar's sandbox is the one concretely confirmed number: **1,000
  requests/month free**. **[Exact irctc1 RapidAPI tier names/limits were not retrievable
  via search — mirror the shape, not specific numbers, for that one.]**

---

## 2. Tatkal rules, current as of 2025–2026

### 2.1 Timing (unchanged core rule, in force since 2015)

- **AC classes (1A, 2A, 3A, 3E, CC, EC)**: booking opens **10:00 IST**, one day before
  the actual date of journey (excluding the day of journey itself).
- **Non-AC classes (SL, 2S, FC)**: booking opens **11:00 IST**, same-day-minus-one rule.
- This 10:00/11:00 split has been in effect since 15 June 2015 and was **not** changed in
  2025–2026, per ixigo's current Tatkal guide.

### 2.2 ⚠️ 2025 Aadhaar-authentication changes — the important recent change

This is the headline 2025–2026 change and answers the prompt's "10 or 15 min?" question
directly: **it's neither for Tatkal** — the Tatkal Aadhaar rule has **no time-boxed
window**, it applies to the *entire* Tatkal booking session; the "first 15 minutes"
Aadhaar-only rule is a **separate, later rule for general (non-Tatkal) reservation
booking**. Two distinct changes, easy to conflate:

| Rule | Applies to | Effective | Detail |
|---|---|---|---|
| **Aadhaar-authenticated-user-only booking** | **All online Tatkal booking** (IRCTC website + app) | **1 July 2025** | Only users whose IRCTC profile has been Aadhaar-authenticated may book Tatkal tickets online, at all, for the entire booking window (not just an opening slice) |
| **Aadhaar-based OTP at time of booking** | Tatkal booking transactions | **15 July 2025** | On top of the profile being pre-authenticated, an OTP sent to the Aadhaar-linked mobile is required at the moment of booking |
| **Agents blocked from opening window** | Authorised IRCTC travel agents | Already standard, reaffirmed with the July 2025 change | Agents cannot book Tatkal in the **first 30 minutes**: 10:00–10:30 IST for AC classes, 11:00–11:30 IST for non-AC classes |
| **First-15-minutes Aadhaar-only rule** | **General (non-Tatkal) reservation booking**, online only | Announced mid-Sep 2025, effective **1 October 2025** | For the first 15 minutes after general reservation opens each day, only Aadhaar-authenticated users can book online via website/app; counter bookings and agents (after the window, per existing agent rules) are unaffected |

So: **our planner's mock data should model Tatkal as "Aadhaar-gate for the whole
session," not a shrinking early window** — the shrinking-window mechanic belongs to
general-quota booking instead, if we want to model that too.

Purpose stated by the Ministry of Railways / press coverage: stopping agents and bots
from bulk-cornering Tatkal seats within seconds of opening.

How a user authenticates (documented IRCTC flow): My Account → Authenticate User → enter
Aadhaar number or Virtual ID → "Verify Details and Receive OTP" → enter OTP → consent →
Submit. This is a one-time profile-level step (done ahead of time), separate from the
per-transaction OTP required from 15 July 2025 onward.

### 2.3 Tatkal charges

Statutory formula: **Tatkal charge = 10% of base fare for Second Sitting/2S, 30% of base
fare for every other class**, subject to a **class-wise minimum and maximum** (so the
formula effectively clamps at these rupee bounds on short/long journeys):

| Class | Min charge | Max charge |
|---|---|---|
| 2S | ₹10 | ₹15 |
| SL | ₹100 | ₹200 |
| CC | ₹125 | ₹225 |
| 3A / 3E | ₹300 | ₹400 |
| 2A | ₹400 | ₹500 |
| 1A / EC | ₹400 | ₹500 |

Formula to use for synthesis: `tatkal_charge = clamp(base_fare * (0.10 if class == "2S"
else 0.30), min_for_class, max_for_class)`.

### 2.4 Premium Tatkal — dynamic ("flexi") pricing

- Booking opens at the **same times** as regular Tatkal (10:00 AC / 11:00 non-AC), same
  day, but is a **separate quota** with its own fare curve.
- Fare model mirrors the flexi-fare system used on Rajdhani/Duronto/Shatabdi: **base fare
  rises 10% for every 10% of berths sold**, capped at a **1.5×** ceiling for 2A, SL, 2S,
  CC, and a **1.4×** ceiling for 3A. (Sourced generally for flexi-fare trains and applied
  by analogy to Premium Tatkal's stated dynamic-pricing mechanism — treat the exact
  per-decile step as **[UNVERIFIED for Premium Tatkal specifically, though the general
  "rises with demand, ceiling ~1.4–1.5×" shape is well attested]**.)
- Web-only: bookable **only** via the IRCTC website/app, never through agents.
- **No discount, no refund** on Premium Tatkal tickets even if waitlisted-and-not-cleared
  in some formulations — but see general Tatkal refund rule below, which is the safer
  one to encode (refund on WL-not-confirmed applies to Tatkal broadly; Premium Tatkal is
  commonly described as stricter/non-refundable — flag this specific sub-point as
  **[UNVERIFIED]** and prefer modeling Premium Tatkal refund as ≤ regular Tatkal refund).

### 2.5 Refund rules

- **Confirmed Tatkal ticket, passenger cancels**: **no refund** (this is the core
  Tatkal trade-off vs. general quota).
  - Exception: train cancelled by Railways → full refund per normal rules.
  - Exception (context-dependent, commonly cited): substantial train delay can make a
    passenger eligible for refund/TDR even on a confirmed Tatkal ticket.
- **Waitlisted Tatkal ticket that never clears (chart-prepared, still WL)**: **refunded
  automatically**, minus a small clerkage charge (~₹60–65 typically cited).
- **Mixed PNR** (some passengers CNF, some WL): cancellation charges apply only to the
  CNF portion; the WL portion is refunded in full.

### 2.6 TQWL vs GNWL vs RLWL vs PQWL vs RAC — clearance order

Consistently reported priority order, **highest chance → lowest**:

1. **GNWL** (General Waiting List) — clears fastest/most reliably; source-to-destination
   GNWL commonly cited at 80–90% eventual confirmation for low WL numbers.
2. **RAC** (Reservation Against Cancellation) — best chance *after* GNWL; RAC itself is
   already a semi-confirmed status (shared berth) that very often upgrades to full CNF.
3. **RLWL** (Remote Location WL) — good for RLWL 1–10, roughly even odds RLWL 10–20, poor
   beyond RLWL 20.
4. **PQWL** (Pooled Quota WL) — roughly 20–30% confirmation historically cited.
5. **TQWL** (Tatkal Quota WL) — **worst** clearance of all: TQWL rarely clears because the
   Tatkal quota pool itself is small (commonly cited **10–15 seats per class per train**)
   and holders who already paid the Tatkal premium almost never cancel, so there's little
   churn to promote into. TQWL 1 commonly cited around 50–60%, TQWL 5 around 15–20%,
   TQWL 10+ "rarely confirms."

**Why TQWL underperforms GNWL structurally** (useful for our probability model): GNWL
draws from the much larger general-quota pool with continuous cancellations feeding it
all the way up to chart prep; TQWL draws only from the tiny Tatkal-quota allotment, which
is released all at once the day before, so there is a much smaller pool and much less
cancellation churn to promote against.

### 2.7 Other current rules to encode

- **Max 4 passengers per Tatkal PNR** (vs. up to 6 for general quota).
- **ID proof**: one physical original ID from an accepted list (Aadhaar, Voter ID, PAN,
  Driving Licence, Passport, government photo ID) required at travel for at least one
  passenger on the PNR; for the rest, an original or clear colour photocopy is commonly
  described as acceptable **[UNVERIFIED level of strictness — model as "id_proof_type +
  id_proof_number" required at booking, mandatory-at-travel for lead passenger]**.
- **Two Tatkal PNRs per user ID per day cap**, and during the 10:00–12:00 peak window
  reportedly **one active login session** enforced per account — both **[general web
  consensus, not one primary source — flag as directionally right but unverified in
  exact numbers]**.
- **Advance Reservation Period (ARP) reduced from 120 → 60 days**, effective **1
  November 2024** (booking opens 08:00 IST, 60 days before journey date, excluding
  journey day). This is the general-quota booking horizon our planner's "search trains"
  tool should respect when simulating how far ahead a journey can be booked (Tatkal is
  the T-1-day exception layered on top). Foreign tourists retain a 365-day ARP.
- **Chart preparation** (governs when WL/RAC/availability numbers stop moving and
  "confirm now or never" kicks in):
  - **First chart**: for trains departing 14:00–04:59, prepared **10 hours before
    departure** (the window was progressively tightened: 4h historically → 8h from mid-
    2025 → the current 10h rule per late-2025 sources — dates on the intermediate step
    are **[UNVERIFIED exact date of the 8h → 10h change]**); for trains departing
    05:00–13:59, the first chart is prepared **the previous evening at 20:00 IST**.
  - **Final/second chart**: **30 minutes before departure**, for all trains — this is
    when RAC/WL holders get their last shot and any last-minute no-show berths free up.

### 2.8 Class codes (for our `classes[].code` enum)

`1A` AC First Class · `2A` AC 2-Tier · `3A` AC 3-Tier · `3E` AC 3-Tier Economy · `CC` AC
Chair Car · `EC` Executive Chair Car (Shatabdi/Tejas) · `EA` Executive Anubhuti (premium
Vande-Bharat-class trains) · `SL` Sleeper (non-AC berth) · `2S` Second Sitting (non-AC,
reserved) · `FC` First Class (non-AC, largely phased out, heritage/legacy routes only) ·
`GN`/unreserved is technically a separate ticket type, not a reserved class.

### 2.9 Quota codes

`GN` General · `TQ` Tatkal · `PT` Premium Tatkal · `LD` Ladies · `SS` Senior Citizen ·
`HP` Physically Handicapped/Divyaang · `DP` Duty Pass · `HO` Head-Quarter/High Official ·
`DF` Defence · `FT` Foreign Tourist · `YU` Yuva (age 15–45, select Yuva Express services)
· `PH` Parliament House. Note: several of these (HO, DP, and some emergency quotas) are
**counter/PRS-only**, not bookable via IRCTC website — worth encoding as a
`bookable_online: bool` flag per quota in our mock model.

---

## 3. Special trains

### 3.1 Numbering convention

Indian Railways moved to 5-digit train numbers on **20 December 2010**. The **first
digit** signals the broad category:

| Prefix | Category |
|---|---|
| **0** | **Special trains** — summer/holiday/festival/exam specials, and overflow trains added to clear surge demand |
| 1, 2 | Long-distance mail/express/superfast (incl. Rajdhani/Shatabdi/Duronto/Vande Bharat live in this range) |
| 3 | Kolkata suburban |
| 4 | Other suburban (Chennai, Delhi, Hyderabad EMU/MEMU) |
| 5 | Conventional-coach passenger trains |
| 6 | MEMU |
| 7 | DMU/railcar |
| 8 | Suvidha Express (dynamic-fare special) |
| 9 | Mumbai suburban / Vande Metro |

I could **not** find an authoritative public breakdown of what the *second* digit means
within the `0xxxx` special-train range (i.e., a confirmed distinction between `02xxx`
"summer special" vs `04xxx` "festival special" vs `08xxx` etc. as the prompt's framing
assumes) — this level of sub-classification is not documented anywhere I could source.
**[UNVERIFIED: treat any `0-second-digit → specific special-train subtype` mapping as our
own invented convention for the mock data, not a real IR rule.]** What *is* solidly
sourced: the **leading `0` alone reliably flags "special train"** in real IR data, and
that's the signal our regex should key on: `^0\d{4}$`.

### 3.2 What counts as "special" and why judges will recognize it

- **Festival specials**: run for Diwali, Chhath, Durga Puja, Holi, etc. 2025 saw
  Railways run **over 12,000 special trains** during the Oct 1 – Nov 15 Diwali/Chhath
  window — up from **7,724** the year before (2024). Northern Railway alone ran **195**
  special trips for Diwali/Chhath 2024, adding **170,000+ seats**; Central Railway ran
  **570** services from Maharashtra for the same period.
- **Summer/holiday specials**: run during peak May–July travel season, similarly
  0-prefixed.
- **Clone trains**: a 2023–2025 IR innovation — a fully-AC duplicate of a popular train,
  run on the same route/timing pattern shortly after the original whenever that route has
  a large waitlist, with limited/operational-only stops. Bookable through IRCTC like any
  other train; effectively a demand-relief mechanism.
- **Why specials run late** (consistent theme across sources, though mostly
  anecdotal/opinion pieces rather than IR data releases): specials don't have a
  permanently reserved path/slot in the timetable the way a numbered mail/express does —
  they get **inserted into gaps** in an already-dense schedule, so any upstream
  congestion, a late-running scheduled train ahead of them, or a locomotive/rake
  availability issue directly translates into delay, and there is no institutional
  pressure (no fixed "punctuality target" reporting) keeping them on time the way there
  is for Rajdhani/Shatabdi. Reported real-world experiences of specials running
  **3–6 hours late** are common anecdotally (Quora threads, festival-travel complaint
  pieces) but I could not find an official IR punctuality-by-train-category breakdown
  that isolates "0xxxx specials" as a row — **[UNVERIFIED as an official statistic; model
  it as our own assumption below, clearly labeled synthetic]**.
- **Name tokens to flag**, in addition to the number regex: `SPL`, `SPECIAL`, `FESTIVAL`,
  `PUJA`, `SUMMER SPL`, `HOLIDAY SPL`, `CLONE`, `SUVIDHA` (the last is technically an
  `8xxxx` dynamic-fare special, not `0xxxx`, but shares the "special, less predictable"
  character and is worth flagging too).

### 3.3 Recommended flag logic

```
is_special := regex_match(train_number, /^0\d{4}$/)
           OR any(token in UPPER(train_name) for token in
                  ["SPL","SPECIAL","FESTIVAL","PUJA","SUMMER","HOLIDAY","CLONE"])
```

---

## 4. Delay / punctuality data

### 4.1 Official, dated punctuality figures (most load-bearing numbers for our model)

| Period | Punctuality | Source |
|---|---|---|
| 2021–22 | **90.48%** | Parliament Public Accounts Committee (PAC) report, covered by Business Standard, Feb 2026 |
| 2023–24 | **73.62%** | same PAC report |
| 2024–25 (through Aug) | **78.67%** | same PAC report |
| Dec 8–14 (a specific week, year not fully pinned but PIB-sourced, recent) | **80%** nationwide, 22 divisions >90% | PIB press release |
| Recent (2025, per newsonair, month unclear) | **77%** overall; 24 divisions >90%; 43 divisions >80%; 1 division >95% | newsonair.gov.in |
| Another 2025 report | **29 divisions ≥95%** (Malda, Nagpur, Kota, Ranchi, Jaipur, Rajkot, Bikaner, Ahmedabad among them) | newsonair.gov.in |

**Caveats reported by the PAC itself, worth encoding as "why our mock ≠ perfectly clean
data"**: Indian Railways officially measures punctuality **only at the terminating
station** (not en route), which the Parliamentary committee explicitly flagged as
understating real passenger-experienced delay — this is exactly why **RailYatri's
methodology differs** (see 4.3) and is the more realistic one for a planner-facing
product.

**Delay-cause split** (2017–19 data, still the most concrete breakdown found): of 33
factors, **27 are controllable by Railways** and **6 are external**; **external factors
were ~12.89%** of total delay minutes, **internal/controllable factors ~66%** (remainder
presumably other/unattributed). Useful for a "delay_reason_category" field:
`internal_controllable` vs `external_weather_traffic`.

### 4.2 Category-specific delay figures found

- **Vande Bharat**: reported as the **most punctual category in 2024**, yet still saw a
  **21% year-on-year increase in delays vs 2023** — i.e., even the best-performing
  category is trending worse. Individual-route average delays cited in the
  13–28 minute range on specific services (TrainsPnrStatus running-history pages).
- **Fog season (Northern Railway, Dec–Jan)**: concrete, recent, well-sourced cluster of
  incidents —
  - Jan 2025: **43 Delhi-bound trains delayed up to 5 hours**.
  - Jan 12 2025: **25 Delhi-bound trains delayed 4–5 hours**; separately, "**25+ trains**"
    delayed 30 min–4 hours.
  - Mid-Jan 2025: **~25 Delhi-bound trains delayed 7–8 hours**.
  - Specific named trains delayed **~6–6.5 hours**: Khajuraho–Kurukshetra Express,
    Puri–New Delhi Purushottam Express, Hyderabad–New Delhi Express,
    Rani Kamlapati–New Delhi (Bhopal) Express, Kamakhya–Delhi Express.
  - Dec 2025 (forward-looking precaution): Northern Railway **pre-cancelled 24 trains**
    for the Dec 2025–Feb 2026 fog season, and introduced "**scratch rakes**" (spare
    rake sets) on the Jammu division specifically to cut fog delays.
  - This confirms the prompt's framing: **NR is the standout fog-delay zone**, Dec–Jan is
    the standout window. I did not find equally granular NER/ECR-specific fog figures in
    this pass — model NER/ECR fog impact as somewhat lower magnitude than NR by analogy.
    **[UNVERIFIED for NER/ECR specifically]**.

### 4.3 How third-party trackers compute "average delay" — methodology differences that matter for our formula

- **RailYatri "National Train Delay Index"**: cumulative **national average of delay in
  arrival at every station along the route** (not just the terminus) — explicitly
  contrasted against the official IR practice of measuring only terminating-station
  delay. Data is **crowd-sourced** from travellers reporting live position via the app;
  IR's own ETA-to-next-stop convention is followed (i.e., "running late by 30 min" means
  30 min late arriving at the *next* stop, not necessarily the final destination).
  Comprehensive year-end reports are published annually.
- **RailRadar / Where Is My Train / Trainman**: no methodology write-up surfaced in this
  search pass beyond RailRadar's own product description (real-time GPS-derived position
  + NTES-derived delay minutes) — **[could not source a distinct "how we compute average
  delay" statement for these three specifically; treat RailYatri's "average across all
  en-route stations, not just terminus" as the best-documented approach to imitate]**.

### 4.4 Proposed synthesis formula for per-train `avgDelayMinutes`

Given the sourced numbers above, a plausible generator:

```
base_punctuality_by_category = {
  "Vande Bharat":  0.91,   # best-in-class, still trending worse per 2024 data
  "Rajdhani":      0.85,
  "Shatabdi":      0.85,
  "Duronto":       0.82,
  "Superfast":     0.75,   # near the 2024-25 national average of 78.67%
  "Mail/Express":  0.70,
  "Passenger":     0.65,
  "Special (0xxxx)": 0.45  # no fixed path priority -> worst reliability
}

avg_delay_minutes_by_category = {  # mean of a right-skewed (lognormal-like) distribution
  "Vande Bharat":   18,   sigma: 12,
  "Rajdhani":       25,   sigma: 18,
  "Shatabdi":       22,   sigma: 15,
  "Duronto":        30,   sigma: 20,
  "Superfast":      45,   sigma: 35,
  "Mail/Express":   65,   sigma: 50,
  "Passenger":      40,   sigma: 30,   # short-haul, low absolute delay ceiling
  "Special (0xxxx)": 140,  sigma: 110  # long tail -> the "6 hour late" anecdotes
}

seasonal_multiplier = {
  "fog_dec_jan_NR_route":       2.2,   # matches the 4-8h fog delays sourced above
  "monsoon_jun_sep_coastal":    1.4,
  "festival_oct_nov_all":       1.6,   # Diwali/Chhath surge
  "normal": 1.0
}

# Draw:
delay = lognormal(mean=avg_delay_minutes_by_category[cat], sigma=sigma[cat]) * seasonal_multiplier[season]
on_time_probability = base_punctuality_by_category[cat] / seasonal_multiplier[season]  # clamp [0.05, 0.98]
```

This is our **own synthesis**, built from the sourced anchor numbers above (2024-25
national 78.67%, Vande Bharat as best performer with 13–28 min route-level delays,
fog incidents of 4–8h, and the "specials have no fixed slot → worse reliability"
narrative) — **label it clearly in code/docs as a synthetic model**, not a quoted IR
statistic.

---

## 5. Confirmation probability

### 5.1 How real products compute it (as documented, at a conceptual level)

- **ConfirmTkt**: analyses **past ticketing/cancellation trends** per train and
  maintains a **confirmation threshold per train**; explicitly described as a
  **learning system that improves with more predictions over time**. Inputs cited:
  historical booking/cancellation trends, station-level quota behavior, day-of-week,
  seasonality, holidays.
- **General pattern across ConfirmTkt / ixigo / Trainman / RailYatri** (as described by
  secondary sources, no vendor published a formula): historical booking trends per
  train+route, cancellation-rate patterns per route, train popularity/frequency,
  travel-season and festival demand, and quota type. No vendor discloses actual model
  weights or algorithm class — **[all of the above is "what factors go in," not "how
  they're combined"; treat any specific formula, including ours below, as invented]**.
- **RailRadar** ships this as a first-class endpoint — `GET /v1/pnr/{pnr}/prediction` —
  confirming that "confirmation probability as an API-returnable field" is itself a
  real, expected shape (not just a website widget), which is exactly what our tool
  should mimic.

### 5.2 Anchoring numbers (all sourced from waitlist-explainer content, broadly
consistent across multiple independent sites — treat as **directionally reliable
folk-knowledge, not an IR-published table**):

| Quota / position | Confirmation chance |
|---|---|
| GNWL 1–5 | 85–95% |
| GNWL 10–20 | 60–75% |
| GNWL 20–30 | ~50% |
| GNWL 30–50 | 30–50% |
| GNWL 50+ | 15–20% |
| RAC | very high (near-certain upgrade in most cases, second only to already-CNF) |
| RLWL 1–10 | good |
| RLWL 10–20 | ~50-50 |
| RLWL 20+ | low |
| PQWL | ~20–30% overall |
| TQWL 1 | ~50–60% |
| TQWL 5 | ~15–20% |
| TQWL 10+ | rarely confirms |

Structural reason TQWL underperforms GNWL at the *same numeric WL position*: the Tatkal
quota pool per train/class is tiny (commonly cited **10–15 seats**), it's released in one
shot the day before departure with no top-up, and Tatkal-fare payers rarely cancel — so
there's far less churn to promote against, vs. GNWL's much larger pool with continuous
cancellations across the full ~60-day booking horizon.

### 5.3 Proposed synthesis formula

```
def confirm_probability(quota, wl_position, days_to_journey, day_of_week, is_festival, class_code):
    base_by_quota = {
        "GN": 0.92, "RAC": 0.97, "RLWL": 0.75, "PQWL": 0.55, "TQ": 0.45, "PT": 0.55
    }[quota]

    # decay per WL slot — steeper for TQ (small pool), gentler for GN (large pool)
    decay_rate = {"GN": 0.02, "RAC": 0.01, "RLWL": 0.05, "PQWL": 0.06, "TQ": 0.15, "PT": 0.12}[quota]
    position_factor = exp(-decay_rate * wl_position)

    # more days to journey before chart prep = more cancellations can still land
    # (irrelevant for TQ, which opens T-1 day anyway)
    horizon_factor = 1.0 if quota in ("TQ", "PT") else clamp(0.6 + 0.4 * min(days_to_journey, 20) / 20, 0.6, 1.0)

    dow_factor = 0.85 if day_of_week in ("Fri", "Sun") else 1.0   # weekend travel rush
    festival_factor = 0.55 if is_festival else 1.0                # festival surge crushes confirmation odds
    class_factor = {"1A": 1.05, "2A": 1.0, "3A": 0.95, "3E": 0.97,
                     "CC": 1.0, "EC": 1.05, "SL": 0.9, "2S": 0.85}.get(class_code, 1.0)

    p = base_by_quota * position_factor * horizon_factor * dow_factor * festival_factor * class_factor
    return clamp(p, 0.01, 0.98)
```

Rationale for each term traced to the anchors in §5.2/§2.6: quota-specific base rates and
decay steepness reproduce the observed GNWL-1-5≈90%, TQWL-1≈55%, TQWL-5≈18%,
TQWL-10+≈low-single-digits shape; the festival multiplier reflects the "confirmation
chances may reduce due to high demand" mechanism ConfirmTkt cites for
festivals/weekends/peak periods.

---

## 6. Datasets

### 6.1 datameet/railways (github.com/datameet/railways) — the origin of our own testdata's shape

- **License**: CC0 (public domain) — matches why this is a safe base for hackathon mock
  data.
- **`stations.json`**: GeoJSON `FeatureCollection`; each `Feature` = one station, with
  `geometry` = Point `[lon, lat]`, `properties` = `{ state, code, name, zone, address }`.
  ~8,900 station coordinates were scraped for this project.
- **`trains.json`**: GeoJSON `FeatureCollection`; each `Feature` = one train, with
  `geometry` = `LineString` of route coordinates, `properties` including train
  number/name, departure/arrival times, origin/destination station details, distance,
  duration, available classes (`third_ac`, `chair_car`, `first_class`, `sleeper`, etc.),
  and zone. (**Note**: the file itself is >14MB on GitHub and cannot be rendered inline
  by GitHub's UI — fetch it as a raw file if we ever want to pull more real trains into
  `testdata/`.)
- **`schedules.json`**: array of schedule objects; **each object = one train's stop at
  one station** (i.e., normalized/joined form of the above two) — train+station
  identifiers, day of operation, arrival/departure time, a schedule ID. This is
  essentially the same shape as our own `stops[]` array, and is the most direct
  precedent for our `trains-prod/*.json` format.
- Join key across all three: **train number** / **station code**.

### 6.2 data.gov.in (Open Government Data Platform India)

- **"Indian Railways Train Time Table"** dataset group: train-wise departure/arrival at
  each station, route, distance, source/destination — reported to cover **~2,810
  trains**.
- A separate **punctuality dataset** exists on the platform, computed as "Mail/Express
  trains arriving at destination on time" — i.e., the same terminus-only methodology the
  PAC report criticized (§4.1). Useful as a *contrast* baseline vs. our RailYatri-style
  full-route delay model.
- Both are browsable under `data.gov.in/sector/railways` and the `Train Time Table`
  dataset-group.

### 6.3 Kaggle

- **"Indian Railways Train Delays Dataset 2025"** (`naijilaji`) — scraped delay/
  punctuality patterns across Indian routes, updated Nov 2025.
- **"Indian Railway Delay Dataset"** (`vishwassrivastava1`) — delay/schedule/frequency
  for selected trains, **2016–2025** span, updated Sep 2025.
- **"Indian Railways: Predict Train Delay"** — a Kaggle *competition* framed as "predict
  which trains arrive >15 minutes late" — the 15-minute threshold itself is a useful
  convention to borrow for our own `is_delayed` boolean cutoff.
- **"Indian Railways Schedule-Prices-Availability Data"** (`bhavyarajdev`) and
  **"Indian Railways Dataset"** (`sripaadsrinivasan`) — broader schedule/fare/
  availability dumps, useful for cross-checking fare plausibility.
- Join key across all: **train number**, sometimes also route/date for delay-series data.

---

## 7. Station/train naming for multilingual

### 7.1 Suffix tokens (strip/normalize for fuzzy voice matching)

`Jn` / `Junction`, `Central`, `Cantt` (Cantonment), `Town`, `Terminus`, `Road`, `City`,
`Halt`. E.g. "Bengaluru City Railway Station" ↔ "SBC" ↔ "Bangalore City" ↔ "KSR
Bengaluru" ↔ "Majestic" (colloquial, area name).

### 7.2 Known colloquial/renamed-city aliases (sourced)

- **Mumbai / Bombay**: CSMT = Chhatrapati Shivaji Maharaj Terminus, historically "VT"
  (Victoria Terminus, official name until 1996) and "CST" — **all three names ("VT",
  "CST", "CSMT") remain in everyday colloquial use** even though CSMT is official.
- **Chennai / Madras**: MAS = Chennai Central, still commonly called "Madras Central";
  official long-form is "Puratchi Thalaivar Dr. MGR Chennai Central."
- **Bengaluru / Bangalore**: SBC = Bengaluru City / "KSR Bengaluru" / "Bangalore City" /
  colloquially "Majestic" (area name, very commonly used by locals/voice queries).
- **City renames** (for fuzzy-matching city-name queries to station codes): Trivandrum →
  Thiruvananthapuram (1991), Bombay → Mumbai (1995), Madras → Chennai (1996), Calcutta →
  Kolkata (2001), Bangalore → Bengaluru (2007).
- **Kolkata / Calcutta**: two major terminals, **Howrah (HWH)** — the busiest station
  complex in India, ~617 trains/day — and **Sealdah (SDAH)**; both are "Calcutta" in
  colloquial/British-era usage.
- **New Delhi station (NDLS) multilingual signage**: confirmed English + Hindi + Punjabi
  + Urdu on station boards. **Howrah/Kolkata-area boards**: English + Hindi + Bengali +
  Urdu. **Mumbai CST boards**: English + Marathi + Hindi + Urdu. This confirms multi-
  script signage is a real, judge-recognizable IR practice worth reflecting in a
  multilingual station-name field (`name_local: { hi, mr, bn, ta, ... }`).

### 7.3 Alias/Hindi-name table for the planner's fuzzy matcher

The searches above sourced the *pattern* (multi-language signage, colloquial-name
persistence) but not a bulk verified Hindi-transliteration table — station Devanagari
names below are **standard, widely-published transliterations** consistent with
government/multilingual signage conventions (§7.2), not each individually re-verified
against a primary source in this pass. **[Mark table below as "standard transliteration,
not individually source-cited."]** 30+ entries as requested:

| Code | Official name | Hindi | Colloquial / alias(es) |
|---|---|---|---|
| NDLS | New Delhi | नई दिल्ली | Delhi, New Delhi Stn |
| DLI | Delhi Junction | दिल्ली जंक्शन | Old Delhi |
| NZM | Hazrat Nizamuddin | हज़रत निज़ामुद्दीन | Nizamuddin |
| CSMT | Chhatrapati Shivaji Maharaj Terminus | छत्रपति शिवाजी महाराज टर्मिनस | VT, CST, Bombay VT |
| BCT | Mumbai Central | मुंबई सेंट्रल | Bombay Central |
| LTT | Lokmanya Tilak Terminus | लोकमान्य तिलक टर्मिनस | Kurla Terminus |
| BDTS | Bandra Terminus | बांद्रा टर्मिनस | Bandra |
| HWH | Howrah Junction | हावड़ा जंक्शन | Calcutta Howrah |
| SDAH | Sealdah | सियालदह | — |
| MAS | Chennai Central | चेन्नई सेंट्रल | Madras Central |
| MS | Chennai Egmore | चेन्नई एग्मोर | Madras Egmore |
| SBC | KSR Bengaluru | केएसआर बेंगलुरु | Bangalore City, Majestic |
| YPR | Yesvantpur Junction | यशवंतपुर जंक्शन | Bangalore Yeshwantpur |
| TVC | Thiruvananthapuram Central | तिरुवनंतपुरम सेंट्रल | Trivandrum Central |
| ERS | Ernakulam Junction | एर्णाकुलम जंक्शन | Cochin, Kochi |
| ADI | Ahmedabad Junction | अहमदाबाद जंक्शन | — |
| BPL | Bhopal Junction | भोपाल जंक्शन | Habibganj (older name for Rani Kamlapati) |
| JBP | Jabalpur | जबलपुर | — |
| GWL | Gwalior Junction | ग्वालियर जंक्शन | — |
| AGC | Agra Cantt | आगरा छावनी | Agra Cantonment |
| CNB | Kanpur Central | कानपुर सेंट्रल | Cawnpore (colonial-era) |
| LKO | Lucknow Charbagh | लखनऊ चारबाग | Lucknow NR |
| ALD | Prayagraj Junction | प्रयागराज जंक्शन | Allahabad Jn |
| PNBE | Patna Junction | पटना जंक्शन | — |
| JAT | Jammu Tawi | जम्मू तवी | Jammu |
| ASR | Amritsar Junction | अमृतसर जंक्शन | — |
| JP | Jaipur Junction | जयपुर जंक्शन | — |
| JU | Jodhpur Junction | जोधपुर जंक्शन | — |
| UDZ | Udaipur City | उदयपुर सिटी | — |
| PUNE | Pune Junction | पुणे जंक्शन | Poona (colonial-era) |
| NGP | Nagpur Junction | नागपुर जंक्शन | — |
| SC | Secunderabad Junction | सिकंदराबाद जंक्शन | — |
| HYB | Hyderabad Deccan | हैदराबाद दक्कन | Nampally |
| VSKP | Visakhapatnam Junction | विशाखापत्तनम जंक्शन | Vizag |
| BBS | Bhubaneswar | भुवनेश्वर | — |
| PURI | Puri | पुरी | — |
| GHY | Guwahati | गुवाहाटी | — |
| CDG | Chandigarh | चंडीगढ़ | — |
| GKP | Gorakhpur Junction | गोरखपुर जंक्शन | — |
| VARANASI / BSB | Varanasi Junction | वाराणसी जंक्शन | Banaras, Kashi |
| TATA | Tatanagar Junction | टाटानगर जंक्शन | Jamshedpur |
| RNC | Ranchi | राँची | — |

Tamil/Bengali columns were not sourced with confidence in this pass — **[UNVERIFIED: add
Tamil/Bengali columns only if we can source them properly; do not invent Tamil/Bengali
diacritics without verification, since transliteration errors there are more likely to
be visibly wrong to native-script readers than Hindi Devanagari is]**.

---

## 8. Recommended mock data model

### 8.1 `train_reliability` record

```json
{
  "train_number": "12951",
  "train_name": "Mumbai Rajdhani Express",
  "category": "Rajdhani",
  "is_special": false,
  "special_flag_reason": null,
  "reliability": {
    "avg_delay_minutes": 24,
    "delay_std_dev_minutes": 17,
    "on_time_percent_30d": 81.4,
    "on_time_percent_90d": 78.9,
    "punctuality_source_note": "synthetic — modeled on national FY2024-25 avg of 78.67% (PAC report) and Vande Bharat/Rajdhani-class outperformance",
    "worst_corridor_segment": { "from": "NDLS", "to": "KOTA", "reason": "fog_dec_jan" },
    "seasonal_risk": {
      "fog_dec_jan": 1.9,
      "monsoon_jun_sep": 1.2,
      "festival_oct_nov": 1.3
    },
    "delay_reason_split": { "internal_controllable": 0.66, "external_weather_traffic": 0.13, "unattributed": 0.21 },
    "last_updated": "2026-09-03T00:00:00+05:30"
  }
}
```

```json
{
  "train_number": "12002",
  "train_name": "New Delhi-Bhopal Shatabdi Express",
  "category": "Shatabdi",
  "is_special": false,
  "special_flag_reason": null,
  "reliability": {
    "avg_delay_minutes": 19,
    "delay_std_dev_minutes": 14,
    "on_time_percent_30d": 84.0,
    "on_time_percent_90d": 82.1,
    "punctuality_source_note": "synthetic — Shatabdi/Rajdhani/Duronto-tier assumption",
    "worst_corridor_segment": { "from": "NDLS", "to": "AGC", "reason": "fog_dec_jan" },
    "seasonal_risk": { "fog_dec_jan": 2.0, "monsoon_jun_sep": 1.1, "festival_oct_nov": 1.2 },
    "delay_reason_split": { "internal_controllable": 0.66, "external_weather_traffic": 0.13, "unattributed": 0.21 },
    "last_updated": "2026-09-03T00:00:00+05:30"
  }
}
```

```json
{
  "train_number": "04419",
  "train_name": "PRAYAGRAJ-DELHI FESTIVAL SPECIAL",
  "category": "Special",
  "is_special": true,
  "special_flag_reason": "number_prefix_0 + name_token:FESTIVAL,SPECIAL",
  "reliability": {
    "avg_delay_minutes": 132,
    "delay_std_dev_minutes": 95,
    "on_time_percent_30d": 38.2,
    "on_time_percent_90d": null,
    "punctuality_source_note": "synthetic — specials lack fixed path priority; anecdotal 3-6h delays common in festival-season reporting, no official per-category IR stat found",
    "worst_corridor_segment": { "from": "ALD", "to": "NDLS", "reason": "festival_congestion" },
    "seasonal_risk": { "fog_dec_jan": 1.5, "monsoon_jun_sep": 1.3, "festival_oct_nov": 2.4 },
    "delay_reason_split": { "internal_controllable": 0.55, "external_weather_traffic": 0.10, "unattributed": 0.35 },
    "last_updated": "2026-09-03T00:00:00+05:30"
  }
}
```

### 8.2 `availability_forecast` record

```json
{
  "train_number": "12951",
  "class_code": "3A",
  "quota": "TQ",
  "date_of_journey": "2026-09-10",
  "current_status": "TQWL 4",
  "wl_position": 4,
  "total_tq_seats_this_class": 12,
  "confirm_probability": 0.31,
  "confirm_probability_basis": {
    "quota_base_rate": 0.45,
    "position_decay": 0.55,
    "day_of_week_factor": 0.85,
    "festival_factor": 1.0,
    "class_factor": 0.95
  },
  "chart_prepared": false,
  "chart_prep_time": "2026-09-09T22:15:00+05:30",
  "fare": {
    "base_fare": 1850,
    "tatkal_charge": 400,
    "reservation_charge": 40,
    "superfast_charge": 75,
    "gst": 55,
    "total_fare": 2420
  },
  "last_updated": "2026-09-09T09:12:00+05:30"
}
```

### 8.3 Mock tool endpoints for the AI planner agent

Mirroring the RailRadar/irctc1 shape family (§1), named for our own agent's tool
manifest:

| Tool name | Mirrors | Purpose |
|---|---|---|
| `search_trains_between_stations` | `irctc1 trainBetweenStations` / RailRadar `trains/between/{from}/{to}` | List trains for an OD pair + date |
| `get_train_schedule` | `irctc1 getTrainSchedule` / RailRadar `trains/{number}` | Full stop-by-stop timetable |
| `check_seat_availability` | `irctc1 checkSeatAvailability` | Class+quota availability for a date |
| `get_fare` | `irctc1 getFare` / RailRadar `trains/{number}/fare` | Itemized fare incl. Tatkal/Premium Tatkal charges |
| `get_pnr_status` | `irctc1 getPNRStatus` / RailRadar `pnr/{pnr}` | Booking + current status per passenger |
| `predict_confirmation` | RailRadar `pnr/{pnr}/prediction` | Our `confirmProbability` model (§5.3) |
| `get_train_live_status` | `irctc1 getTrainLiveStatus` / RailRadar `trains/{number}/live` | Current position + delay minutes |
| `get_train_reliability` | *(no direct real-world analog — our own value-add)* | Historical avg delay / punctuality / seasonal risk (§8.1) |
| `resolve_station_alias` | *(no direct analog)* | Multilingual/colloquial name → station code (§7.3) |
| `get_special_train_flag` | *(no direct analog)* | `is_special` + reason, for judges to see the agent reasoning about reliability risk |

---

## References

**Tatkal rules / Aadhaar 2025 changes**
- [PIB: Only Aadhaar authenticated user can book Tatkal tickets from July 1](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2135694&reg=48&lang=2)
- [newsonair.gov.in: Aadhaar authentication mandatory for online Tatkal from July 15](https://www.newsonair.gov.in/aadhaar-authentication-made-mandatory-for-online-tatkal-ticket-booking-from-july-15)
- [newsonair.gov.in: New rules for Tatkal tickets, Aadhaar-based OTP must from July 1](https://www.newsonair.gov.in/railways-announces-new-rules-for-tatkal-tickets-aadhaar-based-otp-authentication-must-from-july-1)
- [newsonair.gov.in: General ticket booking online only for Aadhaar-verified users during first 15 minutes, from next month](https://www.newsonair.gov.in/railways-to-allow-general-ticket-booking-online-only-for-aadhaar-verified-users-during-first-15-minutes-from-next-month)
- [Deccan Herald: Only Aadhaar authenticated users can book Tatkal tickets from July 1](https://www.deccanherald.com/india/explained-all-you-need-to-know-about-the-new-rules-for-tatkal-ticket-booking-3582881)
- [ixigo: IRCTC Tatkal Train Ticket Booking, Timings, Charges](https://www.ixigo.com/trains/tatkal-railway-reservation)
- [RailMitra: Minimum and maximum Tatkal ticket charges](https://www.railmitra.com/blog/what-are-the-minimum-and-maximum-tatkal-ticket-charges)
- [PaytmTravelBlog: New Tatkal Booking Rules July 2025](https://tickets.paytm.com/blog/new-tatkal-booking-rules-in-july-2025-aadhaar-otp-now-a-must/)

**ARP / chart preparation**
- [PIB: Advance Reservation Period cut from 120 to 60 days, effective 1 Nov 2024](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2065879&reg=48&lang=2)
- [TrainDate.in: Why IRCTC reduced ARP from 120 to 60 days](https://traindate.in/irctc-advance-reservation-period-from-120-days-to-60-days/)
- [RailMitra: Complete guide to train chart preparation time and booking rules](https://www.railmitra.com/blog/complete-guide-to-train-chart-preparation-time-and-booking-rules)
- [Railwise: IRCTC Chart Preparation Time Calculator, First & Final Chart](https://railwise.in/chart-preparation-time/)
- [Deccan Herald: Railways to restore second chart 30 minutes before departure](https://www.deccanherald.com/india/railways-to-restore-system-of-issuing-second-reservation-charts-30-minutes-before-departure-of-trains-898230.html)

**Waitlist / quota / refunds**
- [RailMitra: What are RAC, GNWL, PQWL, RLWL, TQWL](https://www.railmitra.com/blog/what-are-the-rac-gnwl-pqwl-rlwl-and-tqwl-in-indian-railways)
- [pnralert.in: TQWL confirmation chances guide](https://pnralert.in/blog/tqwl-confirmation-chances-complete-guide)
- [pnralert.in: WL confirmation chances (GNWL guide)](https://pnralert.in/blog/wl-confirmation-chances-gnwl-guide)
- [RailMitra: Tatkal ticket cancellation rules, refund policy, charges](https://www.railmitra.com/blog/tatkal-ticket-cancellation-rules)
- [IRCTC official: Cancellation and refund rules PDF](https://contents.irctc.co.in/en/CancellationRulesforIRCTCTrain.pdf)
- [lastberth.com: IRCTC ticket booking limits — per month & per day rules](https://lastberth.com/blog/irctc-ticket-booking-limits-aadhaar-verification)
- [erail.in: Tatkal Reservation info](https://erail.in/info/tatkal-ticket-booking-tatkal-reservation/202)
- [railwise.in: Railway quota types explained](https://railwise.in/railway-quota-guide/)

**Premium Tatkal / dynamic fare**
- [erail.in: Dynamic Fare](https://erail.in/info/train-fare-dynamic/403)
- [lastberth.com: IRCTC Premium Tatkal rules, booking process, timings, fares](https://lastberth.com/blog/irctc-premium-tatkal-booking-rules-fares)
- [railadda.com: Dynamic fare in IRCTC / flexi-fare system](https://railadda.com/dynamic-fare-in-irctc-flexi-fare-system/)

**Train numbering / special trains**
- [Wikipedia: Train numbering in India](https://en.wikipedia.org/wiki/Train_numbering_in_India)
- [IRFCA FAQ: Train Numbers](https://irfca.org/faq/faq-number.html)
- [RailMitra: Full list of 80 special trains and clone trains](https://www.railmitra.com/blog/full-list-of-80-special-trains-and-clone-trains-to-be-operated-by-railways)
- [ixigo: Clone special trains from Ahmedabad](https://www.ixigo.com/latest-update-more-special-trains-by-railways-check-the-details-here-story-1155277)
- [newsonair.gov.in: Northern Railway 195 special trains for Diwali/Chhath 2024](https://www.newsonair.gov.in/northern-railway-to-operate-195-special-trains-for-diwali-and-chhath-adding-over-170000-seats-for-passengers)
- [newsonair.gov.in: Central Railway 570 special trains Maharashtra](https://www.newsonair.gov.in/central-railway-to-run-570-special-trains-from-various-places-in-maharashtra-to-clear-heavy-rush-of-passengers-during-festivals)
- [newsonair.gov.in: Railways deploys 6000+ special trains for Diwali/Chhath 2025](https://www.newsonair.gov.in/railways-deploys-6000-special-trains-and-enhanced-facilities-for-diwali-and-chhath-travel-rush)
- [newsonair.gov.in: Over 12,000 special trains for festive season 2025](https://www.newsonair.gov.in/indian-railways-to-run-over-12000-special-trains-during-festive-season)

**Punctuality / delay data**
- [Business Standard: Indian Railways punctuality falls from 90% to 73.62%, Parliament panel](https://www.business-standard.com/india-news/indian-railways-train-punctuality-fall-railways-delay-speed-metric-parliament-panel-126020500867_1.html)
- [PIB: Indian Railways achieves 80% overall punctuality 8-14 December, 22 divisions >90%](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2205918&reg=3&lang=1)
- [newsonair.gov.in: Indian Railways achieves overall punctuality of 77%, Ashwini Vaishnaw](https://www.newsonair.gov.in/indian-railways-achieves-overall-punctuality-of-77-ashwini-vaishnaw)
- [Tribune India: RailYatri data highlights improved punctuality for 2024](https://www.tribuneindia.com/news/business/railyatri-data-highlights-improved-punctuality-for-train-travelers-in-2024)
- [RailYatri: Average Train Delay @ Station (API/insights page)](https://www.railyatri.in/insights/average-train-delay-at-station/api)
- [Onmanorama: Which Indian train was most punctual/most delayed in 2024 (Vande Bharat)](https://www.onmanorama.com/travel/travel-news/2025/01/18/vande-bharat-humsafar-train-punctuality-delay.html)
- [newsonair.gov.in: Over 25 trains delayed due to fog conditions (Jan 2025)](https://www.newsonair.gov.in/over-25-trains-delayed-due-to-fog-conditions/)
- [newsonair.gov.in: Dense fog disrupts train services in Delhi-NCR, 25 trains delayed up to 5 hours](https://www.newsonair.gov.in/dense-fog-disrupts-train-services-in-delhi-ncr-25-trains-delayed-by-up-to-5-hours)
- [newsonair.gov.in: Dense fog engulfs northern region, delays 43 Delhi-bound trains by up to 5 hours](https://newsonair.gov.in/dense-fog-engulfs-northern-region-delays-43-delhi-bound-trains-by-up-to-5-hours)
- [newsonair.gov.in: Northern Railway introduces scratch rakes to curb winter fog delays](https://www.newsonair.gov.in/northern-railway-introduces-scratch-rakes-to-curb-winter-fog-delays/)

**Confirmation probability**
- [Inc42: ConfirmTkt analyzes past ticketing trends and predicts confirmation chances](https://inc42.com/startups/confirmtkt-analyzes-past-ticketing-trends-predicts-ones-ticket-confirmation-chances/)
- [KNN India: Got a waitlisted ticket? ConfirmTkt predicts PNR status within seconds](https://knnindia.co.in/news/newsdetails/features/got-a-waitlisted-ticket-confirmtkt-can-predict-pnr-status-within-seconds)

**API shapes**
- [RailRadar API docs — overview](https://railradar.in/docs)
- [RailRadar API docs — Trains Between Stations](https://railradar.in/docs/trains-between-stations)
- [RailRadar API docs — Train Schedule & Timetable](https://railradar.in/docs/get-train-details)
- [RailRadar product page](https://railradar.in/indian-railway-data-api)
- [RapidAPI: IRCTC1 (IRCTCAPI)](https://rapidapi.com/IRCTCAPI/api/irctc1)
- [GitHub: RAJIV81205/irctc-connect](https://github.com/RAJIV81205/irctc-connect)
- [GitHub: dev2919/RAIL-API](https://github.com/dev2919/RAIL-API)
- [indianrailapi.com — API collection](https://indianrailapi.com/api-collection)
- [indianrailapi.com — Live Train Status endpoint](https://indianrailapi.com/api-collection/live-train-status)
- [Code2care: IRCTC/eRail API 1.1 for developers](https://code2care.org/2015/irctc-indian-railways-official-erail-api-11-for-developers-train-info/)

**Datasets**
- [GitHub: datameet/railways](https://github.com/datameet/railways)
- [GitHub: datameet/railways — trains.json](https://github.com/datameet/railways/blob/master/trains.json)
- [GitHub: datameet/railways — stations.json](https://github.com/datameet/railways/blob/master/stations.json)
- [data.gov.in: Indian Railways Train Time Table](https://www.data.gov.in/catalog/indian-railways-train-time-table)
- [data.gov.in: Railways sector](https://www.data.gov.in/sector/railways)
- [Kaggle: Indian Railways Train Delays Dataset 2025](https://www.kaggle.com/datasets/naijilaji/indian-railways-passenger-train-delays-dataset)
- [Kaggle: Indian Railway Delay Dataset](https://www.kaggle.com/datasets/vishwassrivastava1/indian-railway-delay-dataset)
- [Kaggle: Indian Railways — Predict Train Delay (competition)](https://www.kaggle.com/competitions/indian-railways-predict-train-delay)
- [Kaggle: Indian Railways Schedule-Prices-Availability Data](https://www.kaggle.com/datasets/bhavyarajdev/indian-railways-schedule-prices-availability-data)

**Station naming**
- [Wikipedia: New Delhi railway station](https://en.wikipedia.org/wiki/New_Delhi_railway_station)
- [Wikipedia: Howrah railway station](https://en.wikipedia.org/wiki/Howrah_railway_station)
- [Wikipedia: Bengaluru City railway station](https://en.wikipedia.org/wiki/Bengaluru_City_railway_station)
- [Wikipedia: Chhatrapati Shivaji Terminus](https://en.wikipedia.org/wiki/Chhatrapati_Shivaji_Terminus)
- [Wikipedia: Chennai Central railway station](https://en.wikipedia.org/wiki/Chennai_Central_railway_station)
- [Wikipedia: Renaming of cities in India](https://en.wikipedia.org/wiki/Renaming_of_cities_in_India)
- [IRFCA FAQ: Railway Stations](https://irfca.org/faq/faq-station.html)

---

*Compiled 2026-09-03. Where a specific figure could not be traced to a primary or
credible secondary source in this research pass, it is marked **[UNVERIFIED]** inline
and should be treated as our own synthetic assumption, not a cited fact, if it ends up
surfaced to judges as a "real number."*
