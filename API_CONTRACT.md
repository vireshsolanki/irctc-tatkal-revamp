# Platform 10 — Backend API Contract

This is the complete set of APIs the frontend needs, as built today. The typed,
executable version lives in `frontend/src/lib/contract.ts` (field names there are law);
this document explains semantics, errors, and behavioral budgets for the
backend. If the two ever disagree, fix the backend to `contract.ts`.

> Maintenance note: this document describes the integration contract; `frontend/src/lib/contract.ts` remains the typed source of truth.

**Integration rule:** every frontend call is prefixed with `NEXT_PUBLIC_API_BASE`.
The local app uses the Go backend at `http://localhost:8080`; authentication
never falls back to a Next.js mock route.

## Endpoint status

| Endpoint | Method | Frontend status |
| --- | --- | --- |
| `/api/trains` | GET | **Live.** Called by `/trains`, `/ready`, `/book`, `/pnr` via one shared query. |
| `/api/time` | GET | Helper ready (`fetchTime`). Clock currently server-rendered; this becomes the clock source once `API_BASE` is set. |
| `/api/window` | GET | **Live.** Returns the Tatkal opening/closing window for a selected train, class, and journey date. |
| `/api/wallet` | GET | **Live.** Returns the signed-in user's RailWallet balance and held amount. |
| `/api/book` | POST | Seam ready (`submitBooking`). Client simulates 650 ms locally until `API_BASE` is set, then POSTs for real. |
| `/api/pnr/{pnr}` | GET | Contract ready (`fetchPnr`). PNR page currently derives from the last booking; can render purely from this endpoint later. |
| `/api/session` | GET | Contract ready (`fetchSession`). It verifies the bearer access token. |
| `/auth/captcha` | POST + GET media | **Live.** One-use visual or audio password-login challenge. |
| `/auth/login` | POST | **Live.** User-ID password login after CAPTCHA verification. |
| `/auth/refresh` | POST | **Live.** Rotates a browser-held opaque refresh token. |
| `/auth/logout` | POST | **Live.** Revokes the current refresh token and access token locally. |

## Conventions

- **All bodies are JSON**, UTF-8. Epochs are **milliseconds**. Dates are `yyyy-MM-dd`.
  Times are `HH:mm`, 24-hour, IST. `runsOn` uses JS numbering: 0 = Sunday … 6 = Saturday.
- **Error envelope** — every non-2xx response should carry:
  ```json
  { "message": "Availability could not be loaded.", "recovery": "Try again when your connection is ready." }
  ```
  `message` is rendered to the user verbatim by the frontend — write it in the
  interface voice (state what happened + what to do, no apology, never vague).
  `recovery` is advisory copy the frontend may show alongside.
- **Unknown query params must be ignored.** The `/trains` page sends its whole
  URL state (`sort`, `filters`, `class`, `schedule`, `now`, …) — only the params
  documented below carry meaning.
- **Demo params** (mock handlers honor them; the backend may ignore them):
  `?latency=3000` (artificial delay, ms), `?fail=1` (forced error),
  `?seed=7` (deterministic data), `?now=<ISO>` (frozen clock for screenshots).
- **`illustrative: true`** must stay on all demo/seed data — the UI uses it to
  label estimates as illustrative (design anti-fabrication rule).
- **CORS:** today everything is same-origin. When `API_BASE` points at another
  origin, allow only the configured app origin, `GET/POST`, `content-type`, and
  `authorization`; never use a wildcard origin.
- **Runtime:** Node only (no edge-runtime behavior), plain JSON over HTTP(S).

---

## 1. `GET /api/trains` — search results + 7-day availability

One call returns the train list **and** availability for 7 running days per
class. The frontend never makes per-day calls (F2/F3 in the build guide).

**Query params**

| Param | Required | Semantics |
| --- | --- | --- |
| `from` | no | Origin match, case-insensitive prefix against the origin station **name or code** (`YPR` matches `YESVANTPUR JN`). Absent → all trains. |
| `to` | no | Same matching for the destination. |
| `date` | no | Journey date. Availability arrays should cover the next 7 **running** days from it (`runsOn` respected). Default: today. *(Mock currently returns a fixed window — backend should honor it.)* |
| `quota` | no | Quota context (`Tatkal`, `Premium Tatkal`, `General`) for availability. *(Mock ignores — backend should honor.)* |

**200 response** — `TrainsResponse`:

```ts
interface TrainsResponse {
  trains: Train[];       // sorted best-first is nice; the client re-sorts anyway
  generatedAt: number;   // epoch ms — drives the "live · Ns ago" freshness label
}
interface Train {
  id: string;            // stable key, e.g. "20686"
  number: string;        // display, e.g. "20686"
  name: string;          // uppercase display name, e.g. "GANDHIDHAM EXP"
  from: string;          // full origin name, uppercase, e.g. "YESVANTPUR JN"
  to: string;
  departure: string;     // "HH:mm" at origin
  arrival: string;       // "HH:mm" at destination (may be a later day)
  duration: string;      // "HH:mm"
  runsOn: number[];      // 0=Sun…6=Sat
  illustrative: true;    // literal true on demo data
  classes: TrainClass[];
  schedule: ScheduleStation[];  // full route, boarding→destination marked by name match
}
interface TrainClass {
  code: string;          // "SL", "3A", "2A"
  label: string;         // "Sleeper", "AC 3-Tier"
  fare: number;          // rupees per passenger
  availability: AvailabilityDay[];  // exactly 7, consecutive running days
}
interface AvailabilityDay {
  date: string;          // yyyy-MM-dd
  state: "AVL" | "RAC" | "WL" | "CLOSED";
  value: string;         // display string: "AVL 24", "RAC 62", "WL 65", "Not open"
  confirmChance: number | null;  // 0–100, or null → UI shows "est. unavailable"
}
interface ScheduleStation {
  code: string;          // "YPR"
  name: string;          // "Yesvantpur Jn" — must case-insensitively equal train.from/to for terminals
  time: string;          // "HH:mm"
  dayOffset: number;     // days after departure day; departure day itself = 1
}
```

**Field rules the UI depends on**
- `confirmChance: null` renders as `est. unavailable` — null is expected for
  `CLOSED` days; never send `0` when you mean "unknown".
- `value` is a display string, not just a number — keep the `"<STATE> <n>"` shape.
- The schedule's first/last stations matching `train.from`/`train.to` become the
  expanded journey segment in the schedule modal; stations beyond them collapse
  into "▸ N earlier/later stations".
- Terminal station names must match `train.from`/`train.to` (case-insensitive),
  or station-code lookup silently degrades.

**Errors:** `503` + error envelope (rendered as the results empty/error card
with a retry).

**Budgets:** polled — stale-while-revalidate with 15 s staleTime, switching to
**5 s** refetches for the armed train near 10:00. Aim for p95 < 300 ms. The
whole 7-day block must arrive in this one response.

---

## 2. `GET /api/time` — server clock

The Clock, countdown, and freshness math all derive from server time so a wrong
device clock can't lie to the user. The client computes an offset once and
re-syncs on tab focus.

- Params: `?now=<ISO>` (demo freeze, optional).
- **200:** `{ "epoch": 1755925800000 }` (ms).
- Budget: trivial; correctness > latency. Must be IST-consistent (`Asia/Kolkata`).

---

## 3. `POST /api/book` — the T-0 race action

The one call the whole product is built around. Everything (passengers, berth
preference, payment method) is collected **before** 10:00; this request is the
single confirm. **Never charge before this call** — the UI promises it.

For example, a journey departing on **Saturday, August 29, 2026** opens for
Tatkal on **Friday, August 28, 2026 at 10:00 IST**. The frontend stages the
request before that moment, checks RailWallet balance, and only then submits.

**Request body** — `BookingRequest`:

```json
{
  "trainId": "20686",
  "classCode": "SL",
  "date": "2026-08-29",
  "passengers": [
    { "id": "anita", "name": "Anita Rao", "age": 34, "type": "Adult" }
  ],
  "paymentMethodId": "railwallet-primary",
  "farePerPassenger": 680,
  "fail": false
}
```

- `farePerPassenger` is the armed fare the user saw. The backend is the
  authority — if the final `BookingResult.fare` differs, the UI shows yours.
- `fail` is a demo flag (forces the error path); ignore it in production.
- `paymentMethodId` identifies the pre-funded internal RailWallet method. The
  wallet must already hold enough RailwayCoins before this call.

**201 response** — `BookingResult`:

```json
{
  "pnr": "demo",
  "trainId": "20686",
  "classCode": "SL",
  "date": "2026-08-29",
  "quota": "Tatkal",
  "passengerCount": 1,
  "fare": 680,
  "status": "confirmed",
  "coach": "B2",
  "berth": 42,
  "bookedAt": 1755925800000
}
```

**Errors** (both render the envelope's `message`; staged work is never dropped):
- `409` — availability changed / seats gone at confirm time.
- `503` — payment handoff failure (the exact failure the UI copy describes).

**Budgets:** this is the race — the demo drill asserts booking submitted < 3 s
with 800 ms network latency, and input→visual response ≤ 100 ms (that part is
frontend). Aim for p95 < 1 s. Retries/dedup on slow timeouts are backend
discretion; the client sends no idempotency key today.

---

## 4. `GET /api/pnr/{pnr}` — reservation chart

Renders the confirmation page. The frontend currently derives this from the
last booking in local storage; once the backend is live this endpoint can be
the sole source, which also makes PNRs shareable across devices.

- Path: the PNR string exactly as returned by `POST /api/book`.
- **200** — `PnrResponse`:

```json
{
  "pnr": "demo",
  "trainId": "20686",
  "trainName": "GANDHIDHAM EXP",
  "trainNumber": "20686",
  "classCode": "SL",
  "quota": "Tatkal",
  "date": "2026-08-29",
  "from": "YESVANTPUR JN",
  "to": "SURAT",
  "departure": "00:03",
  "arrival": "01:38",
  "status": "confirmed",
  "coach": "B2",
  "berth": 42,
  "passengers": [{ "name": "Anita Rao", "type": "Adult", "fare": 680 }],
  "fare": 680,
  "bookedAt": 1755925800000
}
```

- **404** + error envelope for an unknown PNR.

---

## 4.1 `GET /api/window` — Tatkal timing for a journey

The frontend uses this to drive the Ready Room countdown and to verify the
selected journey is still within its Tatkal booking window.

**Query params**

| Param | Required | Semantics |
| --- | --- | --- |
| `trainId` | yes | Train number, for example `20686`. |
| `classCode` | yes | Booking class, for example `SL`. |
| `date` | yes | Journey date at the boarding origin, `yyyy-MM-dd`. |

**200 response**

```json
{
  "trainId": "20686",
  "classCode": "SL",
  "date": "2026-08-29",
  "bookingDate": "2026-08-28",
  "opensAt": 1787881800000,
  "closesAt": 1787932380000,
  "state": "upcoming",
  "source": "railway-feed",
  "rule": "Imported from the upstream railway booking-window feed."
}
```

- `source` is `railway-feed` when an upstream window feed entry exists and
  `timetable-rule` when the backend falls back to the standard Tatkal rule.
- `state` is `upcoming`, `open`, or `closed`.

**Errors:** `400` + error envelope for incomplete or invalid journey details.

---

## 4.2 `GET /api/wallet` — RailWallet balance

The frontend calls this after login so the user knows before the Tatkal bell
whether enough RailwayCoins are present for the staged booking.

**Auth:** bearer access token required.

**200 response**

```json
{
  "userId": "user_000001",
  "availablePaise": 300000,
  "heldPaise": 0,
  "currency": "INR"
}
```

**Errors**
- `401` when the user is not signed in.
- `404` when no RailWallet exists for the signed-in user.
- `503` when the account plane cannot serve the read.

---

## 5. Authentication and session heartbeat (F1)

The production identifier is a Platform 10 User ID. This API never accepts
real IRCTC credentials or interacts with IRCTC systems.

### `POST /auth/captcha`

Issues a one-use CAPTCHA required for every password login. The non-cacheable
response is:

```json
{
  "challengeId": "opaque-random-id",
  "expiresAt": 1755925800000,
  "visualUrl": "/auth/captcha/opaque-random-id/visual",
  "audioUrl": "/auth/captcha/opaque-random-id/audio"
}
```

The visual URL serves SVG and the audio URL serves an accessible rendition of
the same challenge. Rate limits remain the primary bot-abuse control.

### `POST /auth/login`

```json
{
  "loginId": "user_000001",
  "password": "demo-pass-2026",
  "captchaId": "opaque-random-id",
  "captchaAnswer": "ABC123"
}
```

It returns `{ "access": "jwt", "refresh": "opaque-token", "expiresAt": 1755926700000 }`
with `Cache-Control: no-store`. Invalid credentials and CAPTCHA answers use a
generic `401`. Login is limited to five account attempts and thirty IP attempts
per minute; `429` includes the normal error envelope, a numeric `retryAfter`,
and the `Retry-After` header.

### `POST /auth/refresh` and `POST /auth/logout`

Refresh accepts `{ "refresh": "opaque-token" }` and returns the same token
response. It rotates the token, so the old value is dead immediately. Logout
requires the current `Authorization: Bearer <access>` header and refresh body,
then returns `204`.

The frontend stores access in memory and refresh in `sessionStorage`, never in
persisted Zustand/localStorage. This body-token transport is an explicit XSS
limitation.

### `GET /api/session`

This endpoint requires `Authorization: Bearer <access>` and returns:

```json
{ "state": "warm", "expiresAt": 1755927600000 }
```

`401` maps to the frontend's `expired` state. The client owns the temporary
`refreshing` display while it calls `/auth/refresh` and does so roughly at T−6
minutes, never in the final five-second race quiet zone. The Ready Room and
pending intent remain persisted through any re-login.

## 6. Authenticated API requirements

`POST /api/book`, user-scoped PNR/history endpoints, and future account
endpoints require a bearer access token. The backend derives identity from its
verified claims and must reject browser-supplied identity. The Go API adapters
for `/api/time`, `/api/trains`, `/api/book`, and `/api/pnr/{pnr}` must match this
contract before `NEXT_PUBLIC_API_BASE` is advertised as integration-ready.

---

## 7. `POST /api/arm` — booking token + beacon (bot-defence extension)

Added with the backend integration. Arming a train hands the client everything it
needs to prove, at T-0, that its request was not pre-staged. The booking token is a
separate, class-bound credential — it complements the auth access token (§5/§6);
once the auth plane lands, `/api/arm` requires the bearer access token and derives
its subject from the verified JWT claims instead of a guest id.

- **Request:** `{ "trainId": "20686", "classCode": "SL", "date": "2026-08-27" }`
- **201:** `{ "token": "<signed booking token>", "beacon": "<64-hex>", "expiresAt": 1755927600000 }`
- The token is class-bound and carries a limited entitlement (retries included).
  At submit time the client generates a fresh `idempotencyKey` (`crypto.randomUUID()`)
  and computes `proof = hex(SHA256(beacon + "\0" + token + "\0" + idempotencyKey))`.
- `POST /api/book` gains optional fields: `token`, `proof`, `idempotencyKey`,
  `autoWaitlist` (server default **true**). A missing/invalid proof → `401` with a
  re-arm envelope. When the window/beacon rotates (e.g. backend restart), re-arm and
  retry with a fresh key.
- `BookingResult.status` and `PnrResponse.status` widen to
  `"confirmed" | "waitlisted"`, with optional `waitlistPosition`. A sold-out booking
  with `autoWaitlist` lands `202` + `waitlisted`; `autoWaitlist: false` restores the
  `409` behavior documented in §3.
- `SessionResponse` gains optional `token` (returned by the `POST /api/session`
  refresh; passed back as `Authorization: Bearer`).

## 8. Ops endpoints — `/api/ops/*` (dashboard + waitlist screens)

CamelCase, epoch-ms mirrors of the engine's internal ops surface, served with CORS
alongside the rest of `/api/*`:

- `GET /api/ops/dashboard` → `{ metrics, shards, reconciliation, generatedAt }` —
  request/allocation/reject/oversell/ticketsSold counters (legacy/revamp/overall),
  `jainIndex`, `stationCounts`, `invariantOk`, `reconciliationOk`, per-shard
  occupancy summaries, and the allocation/settlement/compensation ledger.
- `GET /api/ops/fragmentation?train=&class=&date=` →
  `{ trainId, trainName, classCode, date, legs: ["SBC→YPR", …],
     rows: [{ berth, coach, seat, occupancy, usedLegs, freeLegs }], generatedAt }` —
  the berth-calendar heatmap source.
- `GET /api/ops/waitlist?train=&class=&date=` →
  `{ trainId, classCode, date, entries: [{ pnr?, position, status
     ("waitlisted"|"pending_payment"|"chart_frozen"), from, to, amountRupees,
     requestedAt, lastUpdatedAt }], generatedAt }` — user ids are never exposed.

## Non-goals (don't build these yet)

- Station autocomplete/typeahead — search is free-text plus saved routes in v1.
- Per-day or per-class availability endpoints — one batched 7-day response only.

## Backend "done" for this frontend

- [ ] `GET /api/trains` honors `from`/`to` (name-or-code prefix) and returns
      7-day availability per class in one response.
- [ ] `GET /api/time` returns ms epoch.
- [ ] `POST /api/book` returns `BookingResult` or a `409`/`503` error envelope.
- [ ] `GET /api/pnr/{pnr}` round-trips what booking returned.
- [ ] Auth CAPTCHA, login, refresh, logout, and `GET /api/session` match section 5.
- [ ] Errors always use the `{ message, recovery }` envelope — `message` is
      user-facing copy.
- [ ] CORS open to the app origin when hosted separately.

## Phase 2 — planner endpoints

See `/docs` (or `/api/docs` / `/api/openapi.json`) for full OpenAPI 3.0 schemas and payload specifications.

### Gateway planner endpoints (Go backend)

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/stations` | GET | Searches and auto-completes station catalog with alias and city code matching. |
| `/api/trains` | GET | Queries train availability with rich filter params (`from`, `to`, `date`, `class`, `quota`, `sort`, `latency`). |
| `/api/trains/{number}/reliability` | GET | Returns historical OTP, cancellation rate, and delay distribution for a train. |
| `/api/trains/{number}/confirmation` | GET | Returns probability and confirmation odds for waitlisted bookings on this service. |
| `/api/trains/{number}/demand` | GET | Returns booking demand pressure, velocity metrics, and quota exhaustion indicators. |
| `/api/plans` | POST | Creates a pre-Tatkal travel booking plan with passengers, preferences, and payment mode. |
| `/api/plans/{id}` | GET | Retrieves an existing pre-Tatkal booking plan by unique identifier. |
| `/api/openapi.json` | GET | Serves the machine-readable OpenAPI 3.0 specification for all gateway routes. |
| `/api/docs` | GET | Serves interactive Swagger UI documentation for exploring and testing gateway APIs. |

#### Rate limiting (429 Too Many Requests)

Public search endpoints (`GET /api/stations`, `GET /api/trains`, `GET /api/trains/{number}/reliability`, `GET /api/trains/{number}/confirmation`, and `GET /api/trains/{number}/demand`) enforce per-IP token bucket rate limiting (default 60 requests/minute). When exceeded, the gateway responds with HTTP 429 and a `Retry-After` header specifying the wait duration in seconds:

```json
{
  "message": "Too many requests.",
  "recovery": "Wait a minute and try again.",
  "retryAfter": 20
}
```

### Planner agent routes (Next.js service)

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/agent/sessions` | POST | Creates or resumes a conversational travel planner AI agent session. |
| `/api/agent/chat` | POST | Streams multi-turn chat responses and tool calls for conversational journey planning. |
| `/api/stt/transcribe` | POST | Transcribes audio speech input to text using Sarvam AI speech-to-text models. |
| `/api/ops/agent` | GET | Returns observability metrics, token usage, latency, and session stats for the AI agent. |

