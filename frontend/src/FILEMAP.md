# Platform 10 Phase 2 — Frontend File Map

Comprehensive directory and file map for Platform 10 Phase 2 ("Say it. We plan it.").

---

## 1. App Routes (`src/app`)

### User-Facing Pages
- `src/app/page.tsx` — Landing page (`/`) where the prompt-and-mic box is the hero, backed by facts, how-it-works rail, demand line, and honesty disclosure.
- `src/app/plans/page.tsx` — Plans home (`/plans`) displaying saved booking plans with voice attribution tags and chat re-opening links.
- `src/app/plan/new/page.tsx` — Quick mode plan builder (`/plan/new`) accepting pre-filled trip parameters for non-AI fallback booking.
- `src/app/planner/[sessionId]/page.tsx` — Interactive trip planner (`/planner/[sessionId]`) hosting chat conversation, train recommendations, and sticky plan panel.
- `src/app/race/[planId]/page.tsx` — The 10:00:00 Tatkal race screen (`/race/[planId]`) executing pre-armed one-tap payment and booking.
- `src/app/pnr/[id]/page.tsx` — Post-booking PNR status screen (`/pnr/[id]`) displaying confirmed coach/berth details.
- `src/app/ops/page.tsx` — Operations dashboard (`/ops`) showing system throughput, agent telemetry, and the live Tatkal demand board.
- `src/app/waitlist/page.tsx` — Standalone confirmation probability calculator and waitlist tracking screen (`/waitlist`).
- `src/app/layout.tsx` — Root HTML layout configuring fonts, metadata, and core application provider wrappers.
- `src/app/providers.tsx` — Client context provider wrapper configuring TanStack React Query and UI state containers.
- `src/app/globals.css` — Global stylesheet defining Navy tokens, typography rules, layout utilities, and reduced-motion resets.
- `src/app/auth/callback/route.ts` — Authentication callback route handling identity verification tokens.

### API Routes (`src/app/api`)
- `src/app/api/agent/sessions/route.ts` — Session lifecycle route creating new anonymous session tokens with language preferences.
- `src/app/api/agent/sessions/[id]/route.ts` — Session turn retrieval endpoint fetching persisted messages and extracted slots.
- `src/app/api/agent/chat/route.ts` — (planned: P2 LivePlannerHost) AI SDK v7 streaming chat endpoint orchestrating Sarvam 105B, tool calls, and grounded fact checks.
- `src/app/api/agent/eval/route.ts` — (planned: P2 LivePlannerHost) Telemetry endpoint for recording prompt evaluation metrics and extraction accuracy.
- `src/app/api/stt/transcribe/route.ts` — Speech-to-text proxy streaming audio clips to Sarvam Saaras API and returning transcripts.
- `src/app/api/ops/agent/route.ts` — Planner service telemetry endpoint reporting 24h turn counts, latency, tool calls, and grounding rejects.
- `src/app/api/ops/dashboard/route.ts` — Gateway telemetry proxy reporting backend memory allocator and DynamoDB commit rates.
- `src/app/api/ops/fragmentation/route.ts` — Internal berth bitmap fragmentation diagnostic endpoint.
- `src/app/api/ops/waitlist/route.ts` — Tatkal waitlist queue depth and clearing analytics endpoint.
- `src/app/api/session/route.ts` — User authentication session validation and profile retrieval endpoint.
- `src/app/api/time/route.ts` — Reference server clock endpoint supporting the `?now=` frozen time override.
- `src/app/api/trains/route.ts` — Train schedule and availability search proxy forwarding to Go backend.

---

## 2. Components (`src/components`)

### Landing Components (`src/components/landing/*`)
- `src/components/landing/LandingHero.tsx` — Hero banner housing the headline, PromptBox hero, example query chips, and Tatkal date badge.
- `src/components/landing/FactsStrip.tsx` — Key trust differentiator strip (0 CAPTCHAs at 10:00 · 1 tap to book · Plan the night before).
- `src/components/landing/HowItWorks.tsx` — Vertical step-by-step walkthrough showing real UI fragments from evening planning to morning booking.
- `src/components/landing/DemandLine.tsx` — Real-time ticker showing active plans scheduled for tomorrow's booking window.
- `src/components/landing/LanguageStrip.tsx` — Multilingual carousel cycling identical travel requests across English, Hindi, and Gujarati.
- `src/components/landing/PlanGallery.tsx` — Showcase gallery presenting anonymized example booking plans.
- `src/components/landing/HonestyBlock.tsx` — Transparent disclosure declaring real Tatkal seat quotas alongside synthetic reliability estimates.
- `src/components/landing/LandingFooter.tsx` — Footer with system navigation links, documentation references, and architectural disclaimers.

### Planner Components (`src/components/planner/*`)
- `src/components/planner/PlannerLayout.tsx` — Responsive three-column layout (chat thread, recommendation options, sticky plan panel).
- `src/components/planner/PlannerScreen.tsx` — Top-level coordinator managing chat streams, extracted slots, and proposal updates.
- `src/components/planner/ChatThread.tsx` — Message stream renderer handling user text, tool checklist steps, and assistant replies.
- `src/components/planner/SlotChips.tsx` — Extracted trip parameter chips with locked tomorrow Date and empty amber missing-slot states.
- `src/components/planner/ReadBackBar.tsx` — Confirmation bar prompting user approval before invoking backend train searches.
- `src/components/planner/ToolChecklist.tsx` — Progressive visual checklist showing stations, trains, delays, and odds tool executions.
- `src/components/planner/TrainCard.tsx` — Recommendation card showing schedule, Tatkal fare, confirmation odds, and demand statistics.
- `src/components/planner/DemandBar.tsx` — Compact visual ratio bar comparing planned bookings against available Tatkal seats.
- `src/components/planner/ReliabilityBadges.tsx` — Punctuality and seasonal risk badges (average delay, on-time percentage, festival rush).
- `src/components/planner/WhyThisTrain.tsx` — Expandable justification accordion explaining why this train is ranked over alternatives.
- `src/components/planner/PlanPanel.tsx` — Sticky sidebar summarizing chosen primary train, backups, passengers, and Save & Arm action.
- `src/components/planner/QuickReplies.tsx` — Suggestion chips above chat input (Show backups, AC options, Later departure, Why this train).
- `src/components/planner/GlossaryTip.tsx` — Interactive tap-to-explain tooltip clarifying railway abbreviations (TQWL, RAC, Tatkal).
- `src/components/planner/FixturePlannerHost.tsx` — Test harness host rendering deterministic conversation states from `states.json`.
- `src/components/planner/LivePlannerHost.tsx` — (planned: P2 LivePlannerHost) Production chat host connecting UI to live streaming backend route.

### Hero Inputs & Existing Visual Primitives
- `src/components/PromptBox.tsx` — Hero search input box integrating expandable textarea, MicButton, submit action, and passenger presets.
- `src/components/LanguagePill.tsx` — Single-tap language switcher cycling English, Hindi, and Gujarati without dropdown menus.
- `src/components/MicButton.tsx` — Voice recorder trigger supporting tap-to-record, hold-to-talk, audio waveforms, and error recovery.
- `src/components/ArmedChip.tsx` — Security status pill displaying Aadhaar biometric verification and armed pre-order readiness.
- `src/components/BerthCalendar.tsx` — Calendar matrix displaying seat availability patterns across dates.
- `src/components/BoardHeader.tsx` — Departure station board header displaying route and timestamp.
- `src/components/BookingOutcome.tsx` — Post-race outcome dialog rendering confirmed coach/berth or waitlist placement.
- `src/components/BookingPassengers.tsx` — Passenger list editor enforcing the statutory 4-passenger Tatkal cap.
- `src/components/BookingPayment.tsx` — Payment method selector configuring one-tap wallet authorizations.
- `src/components/Button.tsx` — Core button component implementing Navy design tokens and state styles.
- `src/components/Chip.tsx` — Compact badge primitive used for filters, tags, and status displays.
- `src/components/Clock.tsx` — Digital clock synchronised with server time and sensitive to `?now=` overrides.
- `src/components/FreshnessLabel.tsx` — Timestamp label indicating real-time freshness of train telemetry data.
- `src/components/LoginMenu.tsx` — Authentication modal dialog preserving pending plan state across login redirects.
- `src/components/OpsDashboard.tsx` — Real-time operations monitoring dashboard for backend services.
- `src/components/OpsMetricsBoard.tsx` — High-frequency performance metrics board showing allocations and queue latency.
- `src/components/OutcomeTabs.tsx` — Filter tabs sorting train recommendations by Best chance, Earliest, or Cheapest.
- `src/components/PayStream.tsx` — Animated transaction visualizer active during the 10:00 payment burst.
- `src/components/PlanCard.tsx` — Saved plan summary card used in dashboard and plans gallery views.
- `src/components/PlanDashboard.tsx` — Plan management interface showing readiness checklist prior to 10:00.
- `src/components/PlanHealth.tsx` — Verification health badge showing Aadhaar sync and payment readiness.
- `src/components/PlanSetup.tsx` — Traditional form container for Quick mode booking plan setup.
- `src/components/PlanSetupPickers.tsx` — Selector inputs for station pairs, travel class, and quota in Quick mode.
- `src/components/PlansHome.tsx` — Overview page container listing user's saved booking plans.
- `src/components/PnrConfirmation.tsx` — PNR reservation slip renderer detailing passenger assignments.
- `src/components/RaceScreen.tsx` — High-contention race coordinator executing countdown, arm verification, and 10:00 booking commit.
- `src/components/SearchForm.tsx` — Standard manual train search form.
- `src/components/SignalStrip.tsx` — Connection quality and server latency status bar.
- `src/components/Skeleton.tsx` — Layout placeholder skeleton primitive for loading states.
- `src/components/Suggester.tsx` — Alternative train suggestion panel displayed when primary options are sold out.
- `src/components/TrainRow.tsx` — Compact train result list entry.
- `src/components/WaitlistBoard.tsx` — Waitlist queue status and clearing probability tracker.
- `src/components/train-results.css` — CSS module defining train recommendation card styling.

---

## 3. Libraries (`src/lib`)

- `src/lib/contract.ts` — Canonical TypeScript data contracts matching Go backend APIs and planner service payloads.
- `src/lib/window.ts` — Tatkal window timing logic (AC at 10:00 IST, Non-AC at 11:00 IST) and countdown math.
- `src/lib/plans.ts` — Client-side booking plan store managing creation, persistence, and hydration.
- `src/lib/rank.ts` — Deterministic train ranking algorithm ordering by confirmation odds, delay history, and user preferences.
- `src/lib/store.ts` — Global client state store coordinating active search filters and UI modes.
- `src/lib/auth.ts` — Authentication utility functions managing user sessions and API tokens.
- `src/lib/auth-store.ts` — Zustand store tracking authenticated user profile, Aadhaar verification, and consent.
- `src/lib/language.ts` — Language state manager maintaining user preference across English, Hindi, and Gujarati.
- `src/lib/session.ts` — Anonymous session token manager handling device identity and rate limit cookies.
- `src/lib/tatkal.ts` — Tatkal fare rules and class-specific surcharge calculation utilities.

---

## 4. Agent Services (`src/agent/*`)

- `src/agent/dates.ts` — Multilingual relative date resolver parsing Hindi/Gujarati temporal terms ("kal", "parso", "agle somvar").
- `src/agent/dates.test.ts` — Unit tests validating relative date resolution and out-of-scope day detection.
- `src/agent/festivals-2026.ts` — 2026 Indian national and regional festival calendar for surge warning generation.
- `src/agent/festivals-2026.test.ts` — Unit tests verifying festival date range lookups and warning flags.
- `src/agent/grounding.ts` — Fact-checking validator ensuring all train numbers, times, and fares match verified tool results.
- `src/agent/grounding.test.ts` — Unit tests ensuring ungrounded train facts are stripped from proposals.
- `src/agent/guards.ts` — Required-slot validation guard enforcing a single disambiguation question when origin/destination/class is missing.
- `src/agent/guards.test.ts` — Unit tests asserting zero tool calls when required trip slots are missing.
- `src/agent/journey-date.ts` — Tomorrow-date enforcer ensuring every backend query strictly targets tomorrow (IST).
- `src/agent/journey-date.test.ts` — Unit tests verifying model travel date overrides and server clock injection.
- `src/agent/model.ts` — AI SDK model client configuring Sarvam 105B with temperature and token caps.
- `src/agent/pii.ts` — PII sanitizer scrubbing Aadhaar numbers, phone numbers, and payment details before model inference.
- `src/agent/pii.test.ts` — Unit tests checking masking of 12-digit Aadhaar and contact numbers.
- `src/agent/rate-limit.ts` — Sliding-window rate limiter preventing conversational flooding per session.
- `src/agent/rate-limit.test.ts` — Unit tests verifying 429 rate limit responses and retry headers.
- `src/agent/runtime.ts` — Conversational turn pipeline coordinating scrubbing, slot gates, tool calling, and fact checking.
- `src/agent/schemas.ts` — Zod schema definitions for Slot structures, tool inputs, and PlanProposal envelopes.
- `src/agent/session-store.ts` — JSON-lines session persistence layer managing conversation turn histories.
- `src/agent/session-store.test.ts` — Unit tests validating session persistence, serialization, and retrieval.
- `src/agent/stream-parts.ts` — UI stream encoder emitting text, slot changes, and tool progress events.
- `src/agent/tools.ts` — Read-only agent tools (search_stations, search_trains, get_train_reliability, get_confirmation_probability, get_tatkal_window, propose_plan).
- `src/agent/tools.test.ts` — Unit tests validating tool input validation, caching, and error resilience.
- `src/agent/prompts/planner.v1.md` — System prompt governing Sarvam 105B behavior, language mirroring, and two-sentence summaries.
- `src/agent/testing/mock-gateway.ts` — Standalone mock gateway serving deterministic train fixtures for agent unit tests.

---

## 5. Internationalization (`src/i18n/*`)

- `src/i18n/common.ts` — Common terms, station transliterations, travel classes, and status indicators in EN, HI, and GU.
- `src/i18n/index.ts` — Master translation registry combining common, landing, and planner string tables.
- `src/i18n/landing.ts` — Landing page copy, value propositions, step descriptions, and honesty disclosures in 3 languages.
- `src/i18n/planner.ts` — Conversational assistant responses, missing-slot questions, and confirmation dialogs in 3 languages.
- `src/i18n/use-t.ts` — Type-safe React hook providing localized translation lookups with interpolation support.

---

## 6. Fixtures (`src/fixtures/*`)

- `src/fixtures/agent.ts` — Deterministic agent chat sessions, slot objects, tool executions, and proposals for offline development.
- `src/fixtures/agent.test.ts` — Schema validation tests checking agent fixture integrity against Zod definitions.
- `src/fixtures/ops.ts` — Static operations metrics, queue counts, and latency percentiles for ops dashboard rendering.
- `src/fixtures/trains.ts` — Deterministic train timetable and quota data for the 10 hand-picked demonstration trains.

---

## 7. Developer & Verification Tools (`frontend/tools/*`)

- `frontend/tools/bot-drill.mjs` — Concurrency attack simulator testing bot-defense efficacy under extreme burst traffic.
- `frontend/tools/check-bundle-secrets.mjs` — Build-time scanner checking client bundles for exposed secret keys or private env vars.
- `frontend/tools/sarvam-spike.mjs` — Exploration script evaluating Sarvam 105B streaming speed and tool-calling reliability.
- `frontend/tools/sarvam-spike.report.json` — Empirical benchmark results and latency logs from Sarvam trial runs.
- `frontend/tools/states.json` — Visual regression registry mapping route URLs and state parameters for screenshot verification.
- `frontend/tools/verify.mjs` — Automated Playwright capture harness taking screenshots of all states defined in `states.json`.
- `frontend/tools/verify-subset.mjs` — Fast verification script capturing screenshots for landing and planner states only.

---

## 8. Verification Checklists (`frontend/checks/*`)

- `frontend/checks/bots.md` — Verification criteria for bot mitigation, human verification, and queue fairness.
- `frontend/checks/dashboard.md` — Visual and functional verification checklist for system telemetry screens.
- `frontend/checks/landing.md` — UX audit checklist for the landing page (`/`) across viewports and languages.
- `frontend/checks/planner.md` — State transition checklist for the conversational planner (`/planner`).
- `frontend/checks/plans.md` — Audit checklist for saved plans management and voice attribution tags.
- `frontend/checks/pnr.md` — Verification checklist for PNR confirmation slips and status updates.
- `frontend/checks/race.md` — Verification checklist for the 10:00:00 race screen under load.
- `frontend/checks/waitlist.md` — Verification checklist for waitlist odds estimation and queue visualizations.

---

## 9. Evaluation Suites (`frontend/evals/*`) & E2E Specs

- `frontend/evals/README.md` — Documentation describing golden evaluation sets, red team test cases, and scoring rubrics.
- `frontend/evals/promptfooconfig.yaml` — Promptfoo test runner configuration defining LLM providers and assertions.
- `frontend/evals/validate.mjs` — Offline validation script evaluating golden extraction cases and injection defenses without live API calls.
- `frontend/evals/golden/` — Golden test suite containing 60 trip sentences (20 EN, 20 HI, 20 GU) measuring extraction accuracy.
- `frontend/evals/redteam/` — Red team adversarial suite evaluating prompt injection resistance and PII redaction.
- `frontend/evals/voice/` — Pre-recorded audio evaluation clips in English, Hindi, and Gujarati testing STT transcription.
- `e2e/planner-voice.spec.ts` — (planned: e2e planner/degradation specs) Root Playwright test verifying voice recording to ready plan flow.
- `e2e/degradation.spec.ts` — (planned: e2e planner/degradation specs) Root Playwright test verifying booking resilience with AI switches disabled.
