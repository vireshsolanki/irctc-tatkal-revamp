# Platform 10 Phase 2 — Video Script (3.5 Minutes)
# "Say it. We plan it."

Flow: **The Night Before (Hero) → Hindi Voice Plan → The Ask Gate → The Other-Day Gate → Gujarati Special Warning → Save & One-Tap 10:00 Pay → Ops Demand Board → Honesty Disclosures → Judge Close & Tests.**

- **Target runtime:** 3:40 (3–4 minutes, ~140 words/min, 9 scenes).
- **Frozen reference clock:** `?now=2026-09-04T21:00:00%2B05:30` (Friday, 4 Sep 2026, 21:00 IST; planning for Saturday, 5 Sep 2026).
- **Core premise:** Move all decisions to the night before in your native language. At 10:00, the AI is off the path — one tap to pay.

---

## Pre-flight: Browser Tabs & Terminal (Open in order)

1. `http://localhost:3000/?now=2026-09-04T21:00:00%2B05:30` — Landing page hero (prompt box, mic, Hindi/Gujarati pills, demand line).
2. `http://localhost:3000/planner/sess_fixture?now=2026-09-04T21:00:00%2B05:30&state=confirm-slots` — Planner backup tab (instant slot review).
3. `http://localhost:3000/ops?now=2026-09-04T21:00:00%2B05:30` — Ops dashboard (demand board + agent telemetry tile).
4. `http://localhost:8090/docs` — Go backend interactive OpenAPI docs (Huma UI).
5. **Terminal:** split screen showing test passing summaries (`go test ./...` and `node evals/validate.mjs`).

---

## Numbered Scenes

### Scene 1: The Night Before — The Landing Page & Promise
- **Timing:** 0:00–0:25 (25s)
- **On-screen action:**
  - URL: `http://localhost:3000/?now=2026-09-04T21:00:00%2B05:30`
  - Show clean navy hero without login. Highlight the headline: **"Say where you're going. We'll have it ready for 10:00."**
  - Point to the fixed tag `"Tatkal · for tomorrow, Sat 5 Sep"`, the 3 facts strip (`0 CAPTCHAs at 10:00 · 1 tap to book · Plan the night before`), and the live demand line (`1,240 plans ready for tomorrow's window`).
- **Voice-over:**
  > Every morning, twenty lakh people fight over two lakh Tatkal seats.
  > Today the winner is whoever has the fastest fingers and the fastest internet.
  > We cannot create new train seats.
  > So we moved the entire decision to a calm night before.
  > No forms, no typing rush.
  > Just say where you are going in your own language.
  > We will have your plan ready for ten o'clock.
- **The one thing the viewer should notice:**
  The user is completely signed out. Anyone can land and plan immediately without friction. The travel date is already anchored to tomorrow.

---

### Scene 2: Hindi Voice Request — Delhi to Patna
- **Timing:** 0:25–0:55 (30s)
- **On-screen action:**
  - URL: `http://localhost:3000/?now=2026-09-04T21:00:00%2B05:30`
  - Switch language pill to Hindi (`HI`). Tap the mic and speak (or paste):
    `"दिल्ली से पटना कल, स्लीपर, 3 लोग"`
  - Screen slides into `/planner/[session]?now=2026-09-04T21:00:00%2B05:30`.
  - Extracted chips render: `From: NDLS`, `To: PNBE`, `Date: Tomorrow · Sat 5 Sep`, `Class: SL`, `Passengers: 3`.
  - Read-back confirmation bar: `"Delhi (NDLS) → Patna (PNBE), tomorrow Sat 5 Sep, Sleeper, 3 adults. Search?"` → click Search.
  - Search checklist sweeps through: stations → trains → delays → odds → notices.
  - Honest cards appear: usual delay ("usually 12 min late · 88% on time"), Tatkal odds marked `(estimate)`, and demand vs seats ("310 planned · 120 seats").
- **Voice-over:**
  > Watch someone speak naturally in Hindi.
  > The assistant listens and extracts the journey into editable chips.
  > The travel date stays locked to tomorrow.
  > Before calling any search APIs, it reads the trip back for confirmation.
  > Once approved, it verifies real trains, punctuality, and confirmation odds.
  > The cards are transparent: usual delays, on-time records, estimated waitlist odds, and real demand versus seats.
- **The one thing the viewer should notice:**
  Every single fact comes from real timetable data. Estimates are explicitly marked as estimates, and demand is counted before the window opens.

---

### Scene 3: The "Ask" Moment — Missing Origin Disambiguation
- **Timing:** 0:55–1:15 (20s)
- **On-screen action:**
  - URL: `http://localhost:3000/?now=2026-09-04T21:00:00%2B05:30` (or in chat prompt box)
  - Speak or paste incomplete trip:
    `"Mumbai jaana hai"`
  - Helper renders an empty amber chip for the missing origin.
  - Helper asks exactly one targeted disambiguation question:
    `"कहाँ से चलना है?"`
  - Show network panel or terminal: zero train search APIs are called.
- **Voice-over:**
  > What happens if information is missing?
  > Here the traveler simply says "Mumbai jaana hai".
  > Most AI tools guess an origin or flood the screen with useless search results.
  > Our helper never guesses.
  > It renders an empty amber chip and asks one short question: "Where from?"
  > Zero backend train searches run until all required details are clear.
- **The one thing the viewer should notice:**
  Enforced in code before any tool executes: the helper asks rather than guessing, preventing premature and wasteful API searches.

---

### Scene 4: The "Other Day" Moment — Tatkal Window Lock
- **Timing:** 1:15–1:35 (20s)
- **On-screen action:**
  - URL: `http://localhost:3000/?now=2026-09-04T21:00:00%2B05:30`
  - Speak or paste an out-of-scope date:
    `"agle somvar ko Chennai jana hai"`
  - Helper detects Monday request. Date chip remains firmly locked to `"Tomorrow · Sat 5 Sep"`.
  - Helper explains that Tatkal opens only one day before travel, refuses to search Monday, keeps the plan on tomorrow, and provides a direct link to Quick mode for standard advance booking.
- **Voice-over:**
  > Now the traveler asks for next Monday: "agle somvar…".
  > Real Tatkal tickets open only one day before travel.
  > The system enforces this rule strictly in code.
  > It refuses to search Monday, keeps the date locked to tomorrow, and explains why.
  > If you need advance general booking, it points you straight to Quick mode.
- **The one thing the viewer should notice:**
  The LLM cannot drift or search arbitrary dates. Tomorrow's date is injected and enforced by server logic.

---

### Scene 5: Gujarati Voice Request & Special-Train Warning
- **Timing:** 1:35–2:00 (25s)
- **On-screen action:**
  - Switch language pill to Gujarati (`GU`).
  - Speak or paste:
    `"અમદાવાદથી મુંબઈ કાલે, સ્લીપર, 2 જણ"`
  - URL: `http://localhost:3000/?now=2026-09-04T21:00:00%2B05:30`
  - UI chips and responses stream in native Gujarati script (`ADI → MMCT`, Sleeper, 2 passengers).
  - Train cards display:
    - Primary card: `12902 Gujarat Mail` (high on-time rating, trusted superfast).
    - Warning card: `09562 Okha – Bandra Terminus Weekly Special` with an amber badge: `Special train · seasonal service`, higher historic delay, and an advisory to pick regular scheduled trains first.
- **Voice-over:**
  > Here is a Gujarati voice request for Ahmedabad to Mumbai.
  > Everything renders in native Gujarati script.
  > Notice the difference between the trains.
  > Train 09562 is a seasonal weekly special.
  > The app highlights an amber warning badge for seasonal service and lower punctuality.
  > It guides the traveler to the dependable Gujarat Mail as the primary choice.
- **The one thing the viewer should notice:**
  The system proactively warns travelers away from unreliable seasonal special trains instead of ranking all trains equally.

---

### Scene 6: Save & Arm → Race Screen → One Tap at 10:00
- **Timing:** 2:00–2:30 (30s)
- **On-screen action:**
  - In the plan panel, click **"Save & arm for 10:00"**.
  - Sign-in prompt appears for the first time: sign in as `user_000001` / `demo-pass-2026` with 4-digit captcha.
  - Redirects to `/race/[planId]?now=2026-09-04T21:00:00%2B05:30`.
  - Screen shows countdown clock reaching `10:00:00 IST`, session armed, Aadhaar verification verified.
  - At 10:00, tap **"Pay"** once.
  - Allocation stream finishes in milliseconds: proof verified, hold captured, seat committed, confirmed PNR issued.
- **Voice-over:**
  > Up to this point, the traveler did not even need an account.
  > You only sign in when saving your armed plan.
  > At ten o'clock, the AI helper is completely off the critical path.
  > No forms, no CAPTCHAs, no morning panic.
  > Just one tap on Pay.
  > The core engine commits the seat in eighty-nine nanoseconds, and your PNR is confirmed.
- **The one thing the viewer should notice:**
  The AI planner plans the journey, but never touches money or seat allocation. The 10:00 critical booking path is 100% deterministic and instantaneous.

---

### Scene 7: Ops Board — Real-Time Demand & Planner Telemetry
- **Timing:** 2:30–2:55 (25s)
- **On-screen action:**
  - Navigate to `http://localhost:3000/ops?now=2026-09-04T21:00:00%2B05:30`.
  - Highlight the **Demand Board**: trains ranked by planned passenger intent vs Tatkal seat capacity (e.g. 220 planned for 96 seats).
  - Highlight the **Planner Telemetry Tile**: 24h session counts, turn latencies (p50 turn ms), tool execution counts, and zero grounding rejections.
- **Voice-over:**
  > Here is the operator dashboard.
  > Because passengers plan the night before, railways gain true visibility into demand hours before the rush.
  > We can see exactly where contention will hit at ten o'clock.
  > Beside it, the planner telemetry tile monitors every interaction: latency, tool calls, and zero fact hallucinations.
- **The one thing the viewer should notice:**
  Tatkal demand is no longer an invisible stampede that blindsides infrastructure at 10:00 — it is mapped and visible the night before.

---

### Scene 8: Honesty — What Is Real, What Is Simulated
- **Timing:** 2:55–3:15 (20s)
- **On-screen action:**
  - Scroll down to the **Honesty Block** on `http://localhost:3000/?now=2026-09-04T21:00:00%2B05:30`.
  - Point to the clear disclosure table:
    - Real: Tatkal seat quotas, station codes, train routes, server-side API keys, zero PII shared with AI.
    - Simulated: historical delays and confirmation odds generated from published averages and labelled as estimates; no real IRCTC connection.
- **Voice-over:**
  > We believe in complete transparency with passengers and judges.
  > Our honesty section specifies exactly what is real and what is simulated.
  > Train schedules and Tatkal seat counts are real.
  > Historical delays and confirmation chances are synthetic estimates from historical patterns.
  > We have no connection to IRCTC.
  > And your personal data and API keys never leave our secure server.
- **The one thing the viewer should notice:**
  Every claim and estimate is explicitly labelled; no fake guarantees, no black-box illusions.

---

### Scene 9: Close for Judges — OpenAPI Docs, Tests & The 6-Day Build
- **Timing:** 3:15–3:40 (25s)
- **On-screen action:**
  - Show `http://localhost:8090/docs` (interactive OpenAPI / Huma UI).
  - Cut to terminal running verified test suites:
    `go test ./...` (backend unit + race tests),
    `npm run test && npm run typecheck` (frontend unit + types),
    `node evals/validate.mjs` (golden extraction accuracy + injection evals).
- **Voice-over:**
  > This entire platform was built and verified in six days.
  > A clean OpenAPI contract powers our backend tools and interactive documentation.
  > Rigorous automated test suites ensure race safety, extraction accuracy across three languages, and prompt injection defense.
  > Scarcity is real. But panic at ten o'clock is a choice.
  > Platform 10 gives passengers their morning back.
- **The one thing the viewer should notice:**
  Production-grade architecture, rigorous verification across all layers, and human-centric design built under strict hackathon discipline.

---

## Phase 1 Recap (Core Booking Engine & Architecture)

*Condensed from the Phase 1 script (under 25% original length) for quick reference:*

1. **The Invariant:** Eliminate the 10:00 typing race by moving all decisions to off-peak hours. Identity, payment authorizations, and passenger selections are prepared beforehand in signed tokens, calling zero account databases at 10:00.
2. **Nanosecond Allocation:** A 64-bit in-memory segment occupancy record validates and allocates berths in **89.14 ns/op** with **0 heap allocs/op**. Impossible requests fast-reject in **0.65 ns/op**, preventing stampedes from drowning the system.
3. **Correctness by Structure:** **DynamoDB conditional writes** act as the single source of truth ("write only if berth is free"). In torture benchmarks, 10,000 concurrent goroutines racing for 1,200 berths produced **zero double-bookings**.
4. **Four-Gate Bot Defense:** Requests pass HMAC signature verification, a post-window beacon proof (`SHA256(beacon + token + reqId)`), an entitlement limit (4 attempts max), and randomized wave admission. Bots gain no speed advantage over real humans.
5. **Verified Evidence Ladder:** 14/14 live-stack Playwright browser tests passed; clean 1,000/1,000 JMeter stampede accepted with zero oversells and zero duplicate PNRs.

---

## Recording Notes

Before hitting record, ensure the demo environment matches these exact settings:
- **Browser zoom:** Set to **110%** for clear text legibility on both desktop and mobile viewports.
- **Bookmarks bar:** **Hidden** (clean browser chrome).
- **Reduced motion:** Set `prefers-reduced-motion: off` (ensures natural transition animations render).
- **Microphone permission:** **Granted beforehand** for `http://localhost:3000` to prevent permission popups during recording.
- **Agent mode:** Run with `AGENT_MOCK=0` with a valid `SARVAM_API_KEY` present in `frontend/.env.local`.
- **Fallback plan:** Switch immediately to `AGENT_MOCK=1` if the Sarvam upstream API experiences latency or rate limits.
- **Timeline lock:** Always re-append `?now=2026-09-04T21:00:00%2B05:30` after any page reload to keep the date firmly pinned.

