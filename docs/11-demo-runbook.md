# Platform 10 Phase 2 — Demo Run-Book

Demo execution run-book and verification guide for Platform 10 Phase 2 ("Say it. We plan it.").

---

## 1. Before the demo

Run through this checklist before recording or live demonstration:

- [ ] **Environment files**:
  - Root `.env` present.
  - `frontend/.env.local` present containing:
    ```bash
    NEXT_PUBLIC_API_BASE=http://localhost:8090
    NEXT_PUBLIC_TATKAL_HACKATHON_MODE=1
    SARVAM_API_KEY=<your-key>  # Server-only! NEVER prefix with NEXT_PUBLIC
    ```
- [ ] **Docker engine**: Running.
- [ ] **Host ports**:
  - `:8090` -> Go Backend API (mapped via override; `:8080` is reserved for Oracle on this laptop).
  - `:3000` -> Next.js frontend web app.
- [ ] **Start backend in planner mode** (10-train seed, file-backed plans):
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.override.yml -f docker-compose.planner.yml up -d --build app
  ```
  Pass the override file explicitly: once any `-f` is given, compose no longer auto-loads `docker-compose.override.yml`, and without it the app tries host port 8080 (Oracle) and fails to start.
- [ ] **Verify backend readiness**:
  - Wait for health check: `curl -f http://localhost:8090/healthz` (or visit in browser).
  - Open interactive OpenAPI docs: `http://localhost:8090/docs`.
- [ ] **Start frontend development server**:
  ```bash
  cd frontend && npm run dev
  ```
  App opens at `http://localhost:3000/?now=2026-09-04T21:00:00%2B05:30`.

---

## 2. Frozen clock

Tatkal booking opens one day before travel. Real IRCTC opens AC classes at 10:00 IST and non-AC at 11:00 IST; this demo engine opens every class at 10:00 IST (PRD decision, 2026-09-03), and the honesty block says so. The planner always plans for **tomorrow (IST)** relative to the current clock.

To demonstrate deterministic behavior and specific train schedules across runs, freeze the timeline using the `?now=` query parameter on all URLs:

```
?now=2026-09-04T21:00:00%2B05:30
```

- **Reference moment**: Friday night, 4 September 2026, 21:00 IST.
- **Planner target**: Tomorrow is Saturday, 5 September 2026 (`2026-09-05`).
- **Why this date**: the weekly special `09562` (Okha – Bandra Terminus Weekly Special, boarding at Ahmedabad) runs only on Saturdays, so it appears in the Ahmedabad → Mumbai results with the special-train warning; on any other night it is correctly absent.

---

## 3. Demo script

Execute the demonstration in this exact sequence:

| # | Action / Exact sentence | What the audience should notice | PRD §4 check |
|---|-------------------------|--------------------------------|--------------|
| **0** | **Say Hi**: open a fresh planner session and type/say just `"Hi"` | A chatty greeting card — "Hi! 👋 I'm Platform 10 AI, your fair Tatkal train-planning assistant…" — plus three suggestion chips (Search trains from Delhi to Prayagraj · Tatkal tips for tomorrow · Best trains at 10:00 Tatkal). Zero tool calls: this is a text-only chat turn. | Demonstrates the conversation-first turn (chat vs. search) |
| **1** | **EN Input**: Speak or paste:<br>`"Bengaluru to Chennai tomorrow, chair car, 2 people"` | The search runs immediately — no class question, no read-back/confirm step — straight to a *Thinking · Searching* card, then results in under 12 seconds; parsed chips: `From: SBC`, `To: MAS`, `Date: Tomorrow · Sat 5 Sep`, `Class: CC`, `Passengers: 2`. Live station board times and Tatkal fares rendered. | **Check 1** (<12s Hindi/English response)<br>**Check 2** (zero invented facts, real data)<br>**Check 8** (strictly tomorrow's date) |
| **2** | **HI Input**: Click language pill -> Hindi, speak/paste:<br>`"दिल्ली से पटना कल, स्लीपर, 3 लोग"` | Native Hindi response and script; station chips `NDLS → PNBE`, Sleeper (`SL`), 3 passengers; live confirmation odds and delay estimates displayed. | **Check 1** (Signed-out Hindi plan in <12s)<br>**Check 2** (grounded facts from backend seed)<br>**Check 3** (multilingual extraction) |
| **3** | **GU Input**: Click language pill -> Gujarati, speak/paste:<br>`"અમદાવાદથી મુંબઈ કાલે, સ્લીપર, 2 જણ"` | Native Gujarati response and script; stations `ADI → MMCT`, class Sleeper, 2 passengers; cards show reliable superfast vs local backups. | **Check 3** (9/10 golden set extraction accuracy)<br>**Check 8** (tomorrow-only travel date) |
| **3b** | **Constraint ask**: New session, input:<br>`"mujhe delhi-prayagraj ki train chahiye jo 1hr se kam late chalti ho"` | Thinking card resolves "New Delhi (NDLS) → Prayagraj Jn (ALD)"; exactly two cards come back — Top Match 12310 (~26 min late, ~85% on time) and backup 12394 (~33 min) — reply in Hinglish citing those delay figures; 22406 and anything over 60 min average delay never appears. Follow-up `"which one is fastest?"` is answered from the same results (no new search). | **Check 3** (constraint mapped correctly, multilingual)<br>**Check 10** (one primary + one backup, constraint enforced in ranking) |
| **4** | **The "Ask" Moment**: Input incomplete trip:<br>`"Mumbai jaana hai"` | Helper does **not** search. Prompts with exactly one targeted disambiguation question: `कहाँ से चलना है?` (Where from?). Missing slot shows empty amber chip. Zero premature API searches. | **Check 9** (missing slot triggers exactly 1 question and 0 searches) |
| **5** | **The "Other Day" Moment**: Input out-of-scope date:<br>`"agle somvar ko Chennai jana hai"` | Helper notes Tatkal only opens 1 day prior, refuses to search Monday, keeps the Date locked to tomorrow (`Sat 5 Sep`), and points to Quick mode for standard advance reservation. | **Check 8** (no other travel date ever searched or displayed) |
| **6** | **Special-train warning**: Search Western Railway Saturday route (e.g. Bandra to Bhavnagar / Ahmedabad):<br>`09562` special train card | Amber badge: `Special train · seasonal service`; lower reliability rating, higher historic delay shown with transparent advisory to pick regular scheduled trains first. | **Check 2** (truthful reliability and synthetic train flags) |
| **7** | **Demand line**: Observe card metadata and landing indicator | Real-time demand line: `"220 people planned this train · 96 Tatkal seats"`. Highlights contention ratio before the 10:00 booking window opens. | **Check 5** (demand appears on every card and ops board from saved plans) |
| **8** | **Save & Arm → Race Screen → Pay**: Click `Save & arm for 10:00` | Redirects to `/race/[planId]`; countdown to 10:00:00 IST; armed status with Aadhaar check; at 10:00 one-tap `Pay` completes booking via atomic bitmap allocation. | **Check 4** (clean handoff to booking engine)<br>**Check 7** (core race path remains green) |
| **9** | **Honesty block**: Scroll to the landing page footer | Explicit disclosure: "What is real, what is simulated" — real Tatkal seat counts, real station pairs, synthetic reliability statistics labelled as estimates. | **Check 2** (strict integrity, zero hallucinations) |

---

## 4. Switches and debug modes

Environment and URL flags to control runtime behaviors:

- `AGENT_MOCK=1`: Bypasses external Sarvam AI calls; `/api/agent/chat` streams pre-recorded deterministic fixture responses from `src/fixtures/agent.ts`.
- `AGENT_DISABLED=1`: Disables AI planner entirely; landing page immediately falls back to Quick mode booking (`/plan/new`).
- `STT_DISABLED=1`: Speech-to-text service returns 503; microphone button is hidden from `PromptBox`, falling back cleanly to text input.
- **Fixture states for instant visual review / screenshots**:
  Load `/planner/sess_fixture?now=2026-09-04T21:00:00%2B05:30&state=<name>`:
  - `idle`: Fresh conversation.
  - `needs-slot`: "Mumbai jaana hai" missing origin question.
  - `other-day`: Monday requested; date clamped to tomorrow.
  - `confirm-slots`: Extracted chips ready for read-back confirmation.
  - `searching`: Progress checklist active (stations, trains, reliability, odds).
  - `results`: Complete train cards with demand, badges, and proposal.
  - `results-hi`: Hindi script results.
  - `results-gu`: Gujarati script results.
  - `not-found`: Honest no-train response with alternate stations.
  - `partial-failure`: Degraded backend response with stale indicator.
  - `rate-limited`: 429 backoff warning state.
  - `agent-down`: Fallback to Quick mode link.
  - `saved`: Post "Save & arm" state.

---

## 5. Checks to run before recording

Run all 6 verification suites in order:

1. **Backend suite**:
   ```bash
   cd backend && go test ./...
   ```
2. **Frontend type, unit, and lint tests**:
   ```bash
   cd frontend && npm run test && npm run typecheck && npm run lint
   ```
3. **Verify visual states** (frontend dev server must be running on `:3000`):
   ```bash
   cd frontend && npm run verify
   ```
4. **Offline golden & injection evals validation**:
   ```bash
   cd frontend && node evals/validate.mjs
   ```
5. **Promptfoo LLM evaluation suite** (requires `SARVAM_API_KEY` in `frontend/.env.local`):
   ```bash
   cd frontend && npm run evals
   ```
6. **Playwright end-to-end suite** (from repo root):
   ```bash
   NEXT_PUBLIC_API_BASE=http://localhost:8090 npm run e2e:test
   ```

---

## 6. If something breaks during live demo

- **Planner service returns 503 or Sarvam rate-limited**:
  - Click the **Quick mode** link (`/plan/new`), which pre-fills the extracted slots (`?from=...&to=...&classCode=...`) and books directly without LLM dependency.
- **Microphone fails or audio permission blocked**:
  - Microphone button hides automatically on error or `STT_DISABLED=1`; type the exact sentence into `PromptBox` and press Enter.
- **Backend goes down during presentation**:
  - The landing page stays resilient: cached station fixtures and synthetic demand fallback render without crashing.
