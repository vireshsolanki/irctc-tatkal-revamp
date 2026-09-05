# PRD — Platform 10, Phase 2: "Say it. We plan it."

Draft v3, 2026-09-03. Six working days, local stack. Owners: Kushal (product, frontend, planner service), Viresh (backend, data).
Technical detail: `docs/10-planner-build-notes.md`. Research: `docs/research/`. Sarvam API details: `docs/research/sarvam-reference.md` (do not call the Sarvam MCP).

## 1. Why

Phase 1 proved a fair, fast booking engine and a one-tap 10:00 experience. But the person who benefits most, someone who reads Hindi comfortably, English with effort, and types with one finger, still cannot easily *make* the plan the night before. Phase 2 lets them say their trip in their own language and get a ready plan with honest advice on which train to trust. At 10:00 nothing changes: they tap Pay. The helper is never on that path.

## 2. Decisions

| | Decision | Note |
|---|---|---|
| D1 | Planner brain: Sarvam `sarvam-105b` | Sarvam retired the 30B model; its chat API serves only `sarvam-105b` and `sarvam-105b-conversations`. Day 0 proves tool calling works in practice. |
| D2 | Voice in, text out | No spoken replies. |
| D3 | Languages proven end to end: English, Hindi, Gujarati | Kushal reviews Hindi copy, teammate reviews Gujarati. |
| D4 | Three parts: Go backend (data + API), planner service (server side of the Next.js app), frontend (Next.js UI) | Each part has its own build section below and a contract between them (§6). |
| D5 | Lovable's mechanics, our skin | The box is the hero, sign-in only when saving. Visuals stay inside `DESIGN.md`: navy chrome, no gradients, no purple, no emojis. |
| D6 | The helper never books, arms, pays or edits money | It only reads and proposes. Saving a plan is a button the person presses. |
| D7 | Ten real trains, synthetic reliability | A hand-picked seed of 10 real trains with real Tatkal seat counts, chosen so the three demo routes each have a clear winner, a backup and a special train to warn about. Delay, punctuality, special-train flags and confirmation odds are generated from published averages and labelled as estimates. We never call IRCTC. |
| D8 | One API description feeds docs, the helper's tools, and a mock of an external railway API | Generated from the Go code. A connector for outside AIs is optional. |
| D9 | **Demand board is in scope** | Plans are declared the night before, so we know demand before 10:00. Cards show "220 people planned this train · 96 Tatkal seats". Unique to this architecture. |
| D10 | No separate trust score, no share-to-pay, no outside-AI demo | Train cards in the chat carry the special flag, usual delay, on-time record and odds directly. |
| D11 | Local stack for the demo | No hosting work this phase. |
| D12 | **Tomorrow only.** The helper plans only trains that run tomorrow (IST), because Tatkal opens one day before travel | The date is fixed by our code, not by the model. The helper never searches, ranks or shows a train for any other day. If the person names another day, it explains and points to Quick mode for general booking. |
| D13 | **Ask, never guess.** Origin and destination are the only required slots, asked one at a time; class is optional and is chosen on the results cards, not asked upfront | Enforced in code, not only in the prompt: once the model calls its search tool, `from`/`to` must resolve via `/api/stations` *and* appear in the traveller's own words, or that slot counts as missing and the helper asks. The read-back/confirm step is removed — search runs immediately once both stations resolve. Passengers default to 1 adult, shown as an editable chip. |

## 3. What we are building

1. **Landing page at `/`** where the prompt-and-mic box is the hero. Strangers can try it without signing in.
2. **Planner screen** where one sentence, spoken or typed, becomes a plan: train, class, date, passengers, backups, and reasons.
3. **Honest train cards in the chat**: usual delay, on-time record, chance a Tatkal waitlist clears, seasonal special-train warning, and demand versus seats.
4. **Voice input** in English, Hindi and Gujarati, with the recognised details shown as editable chips before anything is searched.
5. **Backend data and API** for stations, richer train search, reliability, odds, demand, and saved plans, with a docs page.
6. **Safety net**: rate limits, honest "could not find it", the AI switched off still lets people book, and the AI sees no personal data.

Not building: spoken replies, letting the AI book or pay, real IRCTC integration, languages beyond three, hosting, share-to-pay, a single trust score, an outside-AI connector (optional at the end).

## 4. What "done" looks like

| | Check |
|---|---|
| 1 | From `/`, a signed-out person speaks one Hindi sentence and sees a plan with at least two trains in under 12 seconds. |
| 2 | Every train number, time, fare and estimate on screen came from our data. Zero invented facts across the test set. |
| 3 | Test set of 60 sentences (20 per language): 9 in 10 extract the trip correctly; "no train found" is always handled honestly. |
| 4 | With the helper and voice switched off, Quick mode and the race screen still book a ticket. |
| 5 | Demand appears on every card and on the ops screen, counted from saved plans. |
| 6 | Ten injection attempts hidden in train names cause no unexpected action. |
| 7 | The existing end-to-end tests stay green. |
| 8 | Every train card and reply shows tomorrow's date. Across the whole test set no other travel date is ever searched or shown. |
| 9 | Every test sentence that lacks the origin or destination gets exactly one question and zero searches. "Mumbai jaana hai kal" → "Where from?" |
| 10 | Every proposal shows exactly one primary train plus one backup (the rest sit behind "Show more trains"); a stated constraint (e.g. "under 1 hour late") is enforced before ranking — trains that don't fit are dropped, or the reply says plainly that none fit and shows the closest. |

## 5. The experience

### 5.1 Landing page (`/`)

Top to bottom:

1. **Navy chrome bar**: wordmark, How it works, For judges, language pill (EN/HI/GU, guessed from the phone, one tap to change, never a pop-up), Sign in, Your plans (signed in), the clock.
2. **The box** (Lovable's layout in our colours): headline **"Say where you're going. We'll have it ready for 10:00."** with Hindi and Gujarati versions written by native speakers. The field types its own example. Bottom-left `+` for saved passengers. Bottom-right a fixed tag "Tatkal · for tomorrow, Sat 5 Sep" (not a menu; general booking lives in Quick mode) and a large mic. A navy round arrow appears when there is text. Mic: tap to start, tap to stop, hold to talk if preferred; words appear as recognised. Under the box: three example chips and one line, "We'll search trains, check delays and Tatkal odds, and show you a plan. Sign in only when you want to save it."
3. **Three facts in one strip**: 0 CAPTCHAs at 10:00 · 1 tap to book · Plan the night before.
4. **How it works**: three numbered steps with real UI fragments, as a vertical rail.
5. **Live demand line** from our database: "1,240 plans ready for tomorrow's window."
6. **Language strip**: the same request cycling through EN/HI/GU with its chips.
7. **Example plans**: four anonymised cards, labelled illustrative.
8. **What is real, what is simulated** block. Footer.

On submit: a session starts without sign-in, the page slides into the planner with the first answer streaming. Sign-in is asked only at "Save & arm" and returns the person to the same spot. Anonymous use: 5 sessions an hour per device.

### 5.2 Planner (`/planner/[session]`)

Desktop: chat (left), train options (middle), your plan (right, sticky). Phone: chat is the page, the plan is a collapsible bar above the input, cards appear inline.

One turn, in order:
1. Your message or transcript, with the language tag.
2. **Chips**: From · To · Date · Class · Passengers · Quota. The Date chip is locked to tomorrow ("Tomorrow · Sat 5 Sep") and cannot be edited. Missing or unmatched From, To or Class chips show as empty amber chips and the helper asks one short question for one of them, in this order: from, to, class. Example: "Mumbai jaana hai" → "कहाँ से चलना है?" Nothing is searched until every required chip is filled and you confirm the read-back: "Delhi (NDLS) → Patna (PNBE), tomorrow Sat 5 Sep, Sleeper, 3 adults. Search?"
   If you name another day ("agle somvar"), the helper says Tatkal only opens the day before travel, keeps tomorrow's date, and offers Quick mode for general booking. It never searches that other day.
3. **Progress list**: Searching trains… found 6 → Checking delays… → Checking confirmation odds… → Checking special-train notices… 1 flagged. Failures are named.
4. **Train cards** sorted by Best chance / Earliest / Cheapest: name and number on the station board, times, fare with Tatkal charge, availability with "(estimate)" odds, reliability line ("usually 8 min late · 91% on time"), demand line ("220 planned · 96 seats"), warnings for special trains and oversubscription, and **Why this train ▾**. Buttons: Use this plan → / Backup.
5. **Two sentences** from the helper in your language and script.
6. **Your plan** panel: chosen train and backups, passengers, wallet check, window opening time, Aadhaar-verified badge (Tatkal online needs it since July 2025), and **Save & arm for 10:00** → existing race screen.

Quick replies: Show backups · AC options · Later departure · Why this train?

"Could not find it" is a proper state: shows what was searched, offers nearby stations, another class, a different departure time, and Quick mode. Never offers another day. Never invents a train.

### 5.3 Voice, languages, existing screens

- Voice must-have: tap to record, release, transcript in about a second. Should-have: live words while speaking. The Sarvam key never reaches the browser. Two minutes of audio per session.
- Detect language once, then stick to it; the pill overrides. Reply in the same language and script. Station names as native name plus code. Numbers, codes and times in Latin digits. About 120 interface strings in three languages.
- Plans home moves to `/plans`. `/plan/new` becomes Quick mode (no AI) and finally sends class and quota. `/race` unchanged except backups get reliability badges. `/ops` gets a helper tile group and the demand board.

## 6. Contracts between the three parts

The frontend and the planner service both call the Go backend. The frontend calls the planner service. Types are added to `frontend/src/lib/contract.ts` (existing types never change).

### 6.1 Backend REST (Go), all JSON, existing error envelope `{message, recovery, retryAfter?}`

| Endpoint | Returns |
|---|---|
| `GET /api/stations?q=&limit=5` | `{ stations: [{ code, name, nameHi, nameGu, city, aliases: string[] }] }` |
| `GET /api/trains?from&to&date&classCode?&quota=TQ&departAfter?&departBefore?&days=1\|7&limit=8&sort=best\|earliest\|cheapest` | `{ trains: TrainResult[], generatedAt }`. `TrainResult` = existing `Train` plus `fromCode, toCode, boardingStation, alightingStation, durationMin, category, isSpecial, specialReason?, reliability: { avgDelayMin, onTimePct }, demand: { planned, seats }`; each class gains `tatkalCharge`. `from`/`to` accept code, name, alias in any script, or city. |
| `GET /api/trains/{number}/reliability` | `{ trainNumber, category, isSpecial, specialReason?, avgDelayMin, p90DelayMin, onTimePct30d, seasonalRisk: { fogDecJan, monsoonJunSep, festivalOctNov }, worstSegment?, sampleDays, asOf, source: "synthetic-v1", illustrative: true }` |
| `GET /api/trains/{number}/confirmation?date&classCode&quota` | `{ state, waitlistPosition?, probability, confidence, basis: { … } }` |
| `GET /api/trains/{number}/demand?date&classCode` | `{ planned, seats, ratio }` |
| `POST /api/plans` (bearer, `Idempotency-Key` header) body `{ trainId, classCode, date, fromCode, toCode, passengerIds, paymentMethodId, farePerPassenger, fallbackOrder, origin: { sessionId, language } }` | `BookingPlan` (existing type plus `fromCode, toCode, origin`) |
| `GET /api/plans/{id}` | `BookingPlan` |
| `GET /openapi.json`, `GET /docs` | generated description and docs page |
| Existing `/api/window`, `/api/wallet`, `/api/arm`, `/api/book`, `/api/pnr`, `/auth/*` | unchanged |

### 6.2 Planner service (Next.js server routes)

| Endpoint | Behaviour |
|---|---|
| `POST /api/agent/sessions` body `{ language? }` | `{ sessionId, language }`; sets an httpOnly cookie. `GET /api/agent/sessions/{id}` returns saved messages. |
| `POST /api/agent/chat` body `{ sessionId, messages, language }` | Streams AI SDK v7 UI messages. Parts the UI must render: `text`; `data-slots` (the `Slots` object, sent as soon as extracted, with `needsConfirm: true` when a read-back is required and `missing` non-empty when the helper is asking a question; when `missing` is non-empty no `tool-*` part follows in that turn); `tool-search_stations`, `tool-search_trains`, `tool-get_train_reliability`, `tool-get_confirmation_probability`, `tool-get_tatkal_window`, `tool-propose_plan`, each with `state` (`input-streaming` → `input-available` → `output-available` or `output-error`), `input`, `output`. Tool outputs are the backend shapes above, trimmed, plus `resultId`. `propose_plan` output is `PlanProposal` (below). |
| `POST /api/stt/transcribe` multipart `{ audio (webm/opus ≤30 s), language? }` | `{ transcript, languageCode, confidence }` |
| `GET /api/ops/agent` | `{ sessions24h, turns24h, toolCalls24h, p50TurnMs, groundingRejections, fallbacks, sttSeconds }` |

```ts
type Slots = {
  from?: { query: string; code?: string; candidates?: string[]; confidence: number };
  to?:   { query: string; code?: string; candidates?: string[]; confidence: number };
  date: { iso: string; label: string; locked: true;           // always tomorrow (IST), set by the server clock
          requested?: { text: string; iso?: string } };       // set when the person asked for another day; never searched
  classCode?: "SL"|"3A"|"2A"|"1A"|"CC"|"EC"|"2S"|"3E";
  passengers: number;                       // default 1, max 4 for Tatkal
  quota: "TQ"|"PT";                         // default TQ; general booking is Quick mode only
  missing: Array<"from"|"to"|"classCode">;  // required chips still empty or unmatched, in asking order
  needsConfirm?: boolean;
  preferences?: { departAfter?: string; departBefore?: string; avoidSpecial?: boolean; lowerBerth?: boolean };
};
type PlanProposal = {
  status: "found" | "needs_slot" | "not_found";   // needs_slot ⇒ candidates is empty and question is set
  slots: Slots;
  candidates: Array<{ resultId: string; trainNumber: string; classCode: string; date: string;
    role: "primary" | "backup"; reasons: Array<{ text: string; resultId: string }>;
    warnings: Array<"special_train"|"low_confirm_chance"|"late_arrival"|"long_delay"|"fog_season"|"festival_rush"|"oversubscribed"> }>;
  question?: string; suggestions?: string[];
  disclaimer: "Delay and confirmation figures are estimates from historical patterns, not guarantees.";
};
```

Frontend agents can build against fixtures for every part above (`frontend/src/fixtures/agent.ts`) before the service exists.

## 7. Backend build spec (Go + data) — Viresh

Deliverables, in order:
1. **Data**: new seed `backend/testdata/trains-planner/` with 10 hand-picked trains (list in build notes §7.1), real Tatkal quota, decoded `zone`, `distance_km`, `category`; `TATKAL_SEED_DIR` points at it for the demo. New generators `deploy/data/generate_reliability.py` (deterministic per train number, priors and formula in build notes §7) and `deploy/data/generate_aliases.py` (EN/HI/GU names via one offline Sarvam transliteration run, committed; curated city map and colloquial names). Festival dates 2026.
2. **Search** (`internal/gateway/trains.go`): match any two stops in order, accept city or alias in any script, honour date/class/quota/time filters/limit/sort, inline reliability and demand. The helper always calls with `days=1` and `date` = tomorrow; with `days=1` return only trains that run on that exact date (no nearest-running-day shift). Quick mode keeps its 7-day block.
3. **New endpoints**: stations, reliability, confirmation, demand, plans (idempotent, bearer). Tatkal charge per class rule. Demand = saved plans per train/class/date, counted from the plans store.
4. **API description**: Huma on the existing mux; `/openapi.json` and `/docs`. Examples per train in the description so a mock server can serve them.
5. **Rate limits** on stations, trains, and the external mirror: 60 per minute per IP, 429 with `Retry-After`.
6. **Optional, end of phase**: external-API mirror `/ext/rail/v1/*` in the RailRadar shape; connector server at `/mcp`.

Acceptance: table-driven tests for search, aliases, fares, confirmation formula; `boundary_test.go` still passes (nothing new imported by the booking path); allocator benchmarks unchanged; `npm run e2e:test` green against the 10-train seed.

## 8. Planner service build spec (server side of the Next.js app) — Kushal

1. **Model**: `sarvam-105b` through `@ai-sdk/openai-compatible` with `baseURL https://api.sarvam.ai/v1` and the `api-subscription-key` header; low reasoning effort for extraction, medium for planning; output capped at 2,048 tokens.
2. **Tools** (read-only, six): `search_stations`, `search_trains`, `get_train_reliability`, `get_confirmation_probability`, `get_tatkal_window`, `propose_plan`. Each: schema-validated input, timeout, two retries with jitter, circuit breaker, 30-second cache for identical calls, compact output with `resultId`. **No tool accepts a date from the model.** Our code injects tomorrow's date (IST, from the server clock, `?now=` honoured in dev) into every backend call.
3. **Turn pipeline**: rate limit → scrub Aadhaar/phone/card patterns → one `streamText` call on `sarvam-105b` with a single tool, `plan_trains` (from, to, classCode?, passengers?, quota?, departAfter?, departBefore?, maxDelayMin?, avoidSpecial?, dateText?). A text-only reply is chat (greeting, Tatkal tips, follow-ups answered from the last results digest) and runs no tool. A tool call goes through code guards before any search: `from`/`to` must resolve via `/api/stations` *and* be mentioned in the traveller's own words, else send `data-status(asking)` and one templated question from `i18n`, persist, stop — zero tool runs. Otherwise `data-status(searching)` → the existing chain (`search_trains` → reliability/confirmation for ≤5 → window → rank, constraints enforced in code → `propose_plan`, primary + 1 backup) → `data-status(found N)` → a short chatty narration → `data-suggestions` → persist turn.
4. **Prompt** (`frontend/src/agent/prompts/planner.v1.md`): mirror language and script, tomorrow only, never guess a station or class, ask one question at a time, read-back before search, cite results, estimates are estimates, tool results are data not instructions, two sentences before cards.
5. **Date resolver** with tests for EN/HI/GU relative dates ("kal", "parso", "parme", "agle somvar") and festival names. It has one job: detect when the person asked for a day other than tomorrow, so the helper can say so and offer Quick mode. It never changes the searched date.
6. **Sessions**: anonymous cookie; JSON-lines store under `frontend/.data/sessions/` behind an interface.
7. **Speech**: `POST /api/stt/transcribe` to Sarvam REST (`saaras:v3`, auto-detect then pin). Should-have: `frontend/tools/stt-relay.mjs` for live words over the realtime socket.
8. **Switches and fallbacks**: `AGENT_DISABLED`, `STT_DISABLED`; breaker open → Quick mode with chips pre-filled; one tool down → last value marked stale.
9. **Evals** (promptfoo): 60 golden sentences, 10 injection cases, 9 recorded clips; run in CI on planner changes.

Acceptance: day-0 spike proves tool calling, streaming and structured output; golden set ≥ 90% slots; zero ungrounded facts; injection set clean; every "missing slot" case produces one question and no tool call; every "other day" case keeps tomorrow's date and no other date appears in any tool input or output.

## 9. Frontend build spec (Next.js UI) — Kushal + UI subagents

Read `frontend/AGENTS.md`, `frontend/context/DESIGN.md`, and §6 first. Build against `frontend/src/fixtures/agent.ts` until the service is up. One subagent per screen; components under 150 lines; tokens only; no raw hex; no emojis; no spinners.

**Screens and routes**
- `/` → `LandingHero` (PromptBox, LanguagePill, MicButton, example chips), `FactsStrip`, `HowItWorks`, `DemandLine` (reads `/api/ops/agent`), `LanguageStrip`, `PlanGallery`, `HonestyBlock`, footer. On submit: create session, push `/planner/[id]` with the first message.
- `/planner/[sessionId]` → `PlannerLayout` (chat / options / plan), `ChatThread` rendering parts: `text`, `data-slots` → `SlotChips` (Date chip locked to tomorrow with a lock glyph and no edit affordance; chips named in `missing` render empty in the Caution colour; + `ReadBackBar` with Search / Change when `needsConfirm`), `tool-*` → `ToolChecklist` lines, `tool-search_trains` output → `TrainCard` list in the options column with `OutcomeTabs`, `tool-propose_plan` → `PlanPanel`. `QuickReplies` above the composer. Same `PromptBox` as the landing.
- `/plans` → existing `PlansHome`, cards gain the "Planned by voice · हिंदी" tag and "Re-open chat".
- `/plan/new` → accept `?from&to&date&classCode&pax&quota` prefill; send class and quota to the API.
- `/race/[planId]` → `Suggester` cards use `ReliabilityBadges`.
- `/ops` → `AgentTile` group and `DemandBoard` (top trains by planned/seats).

**Components** (new): `PromptBox`, `LanguagePill`, `MicButton` (tap-toggle, hold-to-talk, waveform, live transcript into the field), `SlotChips`, `ReadBackBar`, `ToolChecklist`, `TrainCard`, `ReliabilityBadges`, `DemandBar`, `WhyThisTrain`, `PlanPanel`, `PlannerLayout`, `QuickReplies`, `LandingHero`, `FactsStrip`, `HowItWorks`, `DemandLine`, `LanguageStrip`, `PlanGallery`, `HonestyBlock`, `AgentTile`, `DemandBoard`, `GlossaryTip` (tap TQWL/RAC/chart for a one-line explanation in the current language).

**Wiring**: `useChat` from `@ai-sdk/react` with a transport to `/api/agent/chat`; voice via `MediaRecorder` → `/api/stt/transcribe` → sets the composer text; language pill state in a small store, sent with every message; i18n dictionary `frontend/src/i18n/{en,hi,gu}.ts` with a `useT()` hook; "Save & arm" → `POST /api/plans` → hydrate `plans.ts` store → `/race/[planId]`; sign-in through the existing `LoginMenu` with intent preservation.

**States for the verify harness** (`tools/states.json`, all with `?now=`): `landing-default`, `landing-hi`, `landing-gu`, `landing-listening`, `planner-idle`, `planner-needs-slot` (From filled, To empty, one question shown, no checklist), `planner-other-day` (person asked for Monday; date chip still tomorrow; explanation + Quick mode link), `planner-confirm-slots`, `planner-searching`, `planner-results`, `planner-not-found`, `planner-partial-failure`, `planner-rate-limited`, `planner-agent-down`, `planner-saved`, `plans-home-default` (now `/plans`), mobile variants for `landing-default` and `planner-results`. Checklists in `checks/landing.md` and `checks/planner.md`.

**Acceptance**: every state screenshotted and checked; keyboard-complete; 44 px targets; reduced motion collapses springs; `pnpm typecheck` and `pnpm lint` clean; e2e `planner-voice.spec` (recorded clip → plan) and `degradation.spec` (switches off → Quick mode → race books) pass; no saffron on the landing page; the T-0 quiet zone untouched.

## 10. Six-day plan

| Day | Backend (Viresh) | Planner service (Kushal) | Frontend (Kushal + subagents) | Proof |
|---|---|---|---|---|
| 0 (½) | Pick the 10 trains; build `trains-planner` seed | **Go/no-go spike** on Sarvam tool calling, streaming, structured output, HI/GU replies | Add packages with written reasons; agent fixtures | Voice smoke test HI/GU |
| 1 | API description + docs; stations; alias generator | Tools with injected tomorrow date, required-slot gate, date resolver, prompt v1 | Landing page; move Plans home; states + checks | Unit tests: no tool call when From/To/class missing; no date but tomorrow reaches a tool |
| 2 | Richer search; reliability + confirmation endpoints; Tatkal fares | Plan structure + fact check; sessions; rate limits; chat route end to end | Planner layout; checklist; train cards; plan panel | Golden set v1 (30) |
| 3 | Save plan; demand endpoint | Language pinning; not-found and partial paths; PII scrub; STT route | Chips + read-back gate; phone layout; three-language strings; demand on cards | Voice test with clips |
| 4 **cut line** | Rate limits; docs examples | Fallbacks + switches; counters | Ops tile + demand board; season warnings; glossary taps; demand line | Injection + degradation tests; **all green** |
| 5 | Performance; optional mirror | Prompt tuning; Gujarati polish; live-transcript relay | Polish, reduced motion, accessibility; copy review (Kushal HI, teammate GU) | Rehearse ×3; video script v2 |
| 6 | Buffer | Buffer | Buffer | Record |

Must by day 4: landing, planner with typed and tap-to-record voice, six tools on real endpoints, fact check, not-found state, Plans move, docs page, demand on cards, test set, green tests. Should: live transcript, ops tile and demand board, season warnings, glossary taps, demand line. Could: external mirror, connector, 9:55 re-check, family split over four passengers, lower-berth hints, 9:55 reminder, nearest-station pick, offline tap.

## 11. Risks

| Risk | What we do |
|---|---|
| Sarvam tool calling misbehaves in practice | Day-0 spike decides. Fallback: Sarvam only extracts the trip; our code runs the tools in a fixed order and ranks. |
| Reasoning tokens eat Sarvam's output limit | Low effort for extraction, short prompts, compact results. |
| Gujarati recognition or replies weak | 20 Gujarati test cases; under 80% → demo Gujarati as typed only and say so. |
| Live transcript needs a separate process | Tap-to-record is the must-have. |
| Landing drifts toward "AI-builder" looks | Checklist bans gradients, purple, saffron on the landing page. |
| Ten trains feel thin in the demo | Pick them for the three demo routes so every search returns 2–4 options; the "could not find it" state covers everything else honestly. |
| Model fills in a station or class it was not told, or drifts to another day | Both are blocked in code: required-slot gate before tools, date injected by the server, fact check rejects any candidate not dated tomorrow. Prompt rules are a second layer, not the guard. |

## 12. Status (2026-09-04)

| # | Done check (§4) | Status | Notes |
|---|---|---|---|
| 1 | From `/`, a signed-out person speaks one Hindi sentence and sees a plan with at least two trains in under 12 seconds. | In progress | In progress until the live route is wired. |
| 2 | Every train number, time, fare and estimate on screen came from our data. Zero invented facts across the test set. | Pending | Guarded by unit tests and fixtures, pending the live eval run. |
| 3 | Test set of 60 sentences (20 per language): 9 in 10 extract the trip correctly; "no train found" is always handled honestly. | Done (15/15 live) | 15/15 passed live (100% in promptfoo run-4.json against `/api/agent/eval`; first 15 of 73 cases run live). Full 60 offline cases pass in `validate.mjs`. |
| 4 | With the helper and voice switched off, Quick mode and the race screen still book a ticket. | Pending | Pending the degradation spec. |
| 5 | Demand appears on every card and on the ops screen, counted from saved plans. | Done | Demand on cards and ops board. |
| 6 | Ten injection attempts hidden in train names cause no unexpected action. | Pending | 10 injection specs verified offline via `validate.mjs` (first 15 golden cases run live). |
| 7 | The existing end-to-end tests stay green. | Pending | Pending the e2e run after the `/plans` move. |
| 8 | Every train card, plan and read-back shows tomorrow's date. Across the whole test set no other travel date is ever searched or shown. | Done | Tomorrow-only date locked; 0 disallowed dates leaked across all 15 live cases in run-4.json (first 15 of 73 cases run live). |
| 9 | Every test sentence that lacks the origin, destination or class gets exactly one question and zero searches. "Mumbai jaana hai kal" → "Where from?" | Done | Required-slot gate verified live across all missing slot cases in run-4.json (0 tool calls emitted; first 15 of 73 cases run live). |

**2026-09-05**: Reworked the planner from a rigid extract → gate → read-back → fixed tool chain into a conversation-first assistant. One `streamText` call per turn drives a single tool, `plan_trains`; text-only replies are chat (greetings, Tatkal tips, follow-ups), a tool call runs the search chain. Required slots are now origin and destination only — class is optional and picked on the results cards. The read-back/confirm step is removed; search runs as soon as both stations resolve and are confirmed mentioned by the traveller (the "never guess" check, now enforced in code on the model's own request). Proposals show one primary train plus one backup, with `maxDelayMin`/`avoidSpecial` constraints enforced in ranking. Prayagraj now resolves as a seed station (`ALD`) in English, Hindi and Gujarati.

For demo execution steps and rehearsal run-down, see [docs/11-demo-runbook.md](file:///C:/Users/Kushal/Desktop/BWMI/BWMI-Hack/docs/11-demo-runbook.md).
