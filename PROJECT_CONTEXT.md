# Project context

_A one-stop orientation doc. For working rules see [AGENTS.md](AGENTS.md); for the full spec see
[PLAN.md](PLAN.md); for open defects see [CODEX-REVIEW.md](CODEX-REVIEW.md)._

## What this is

**Platform 10** ("IRCTC Tatkal Revamp") — a hackathon submission that redesigns India's Tatkal
train-ticket booking system to be fair under extreme contention (millions of requests within
seconds of 10:00 IST) instead of rewarding whoever has the fastest bot or fastest fingers.

Repo: `github.com/vireshsolanki/irctc-tatkal-revamp` (origin), working copy at
`BWMI-Hack` (hackathon: BWMI). Current branch: `main`.

The pitch in one line: **move every decision to the calm day before; at 10:00 the only thing
left is review-and-pay** — which is also what defeats bots, since there's nothing left to be
fast at.

## Core technical idea

A berth is a hotel room; the legs between stations are nights. Store each berth as **one 64-bit
word, one bit per leg**. A booking is a bitmask over legs; `occupancy & mask == 0` means it fits;
commit is `occupancy |= mask`. **A double-booking is unrepresentable, not merely unlikely.**

Two tiers:
```
50,000 requests at 10:00:00
     ↓
TIER 1  in-memory bitmap   → rejects ~99%, nanoseconds, no network
     ↓  a few hundred survive
TIER 2  DynamoDB conditional write → authoritative commit (~5ms), distributed CAS
     ↓
~100 succeed (the berths that actually exist)
```
Memory is a hint; DynamoDB is truth. Booking never touches Postgres/Redis — the signed token
carries identity, so bookings keep working even if the account plane is down.

Fairness comes from **randomised queue admission**, not first-come-first-served — this is what
removes the bot advantage without changing the UX (no CAPTCHAs-as-obstacle, no artificial
throttling of humans).

## Repo layout

| Path | What |
|---|---|
| `backend/` | Go services — `internal/alloc` (bitmap allocator, stdlib-only), `internal/store` (DynamoDB/memory), `internal/accounts`+`internal/otp` (Postgres/Redis account plane), `internal/booking` (saga), `internal/queue`, `internal/fairness`, `internal/payment`, `internal/token`, `internal/api`, `internal/metrics`; `cmd/tatkal` entrypoint, `cmd/loadgen` load generator |
| `frontend/` | Next.js "Platform 10" app — the real product UI (Plans home, countdown/arm/pay race screen, PNR, ops, waitlist) |
| `showcase/` | Standalone, backend-free, statically-exported Next.js app for judges: product demo, product thinking, system explorer, engineering blog, demo film |
| `docs/` | Research dossier, HLD, storage decision, bot-defence design, India compliance (Aadhaar/DPDP), international comparison, engineering report |
| `deploy/` | LocalStack init (DynamoDB/S3/SQS), Postgres seed SQL, ECS/Fargate local templates, `data/` generators for trains & synthetic users |
| `e2e/` | Playwright suite against the live local stack (root-level, backend-critical) |
| `reports/` | `loadtest-summary.json` (contract consumed by the showcase), JMeter results, CSV/XLSX testing reports |
| `jmeter/` | JMeter test plans |
| `AGENTS.md` | Working instructions / current priority list — read before writing code |
| `PLAN.md` | The spec |
| `CODEX-REVIEW.md` | Prioritised open defects from a code review pass |
| `API_CONTRACT.md` | Frontend↔backend contract (typed source of truth is `frontend/src/lib/contract.ts`) |

## Current state (as of 2026-08-28, commit `e3aa39e`)

Milestones from `AGENTS.md`:

| Milestone | Status |
|---|---|
| M0 clear the decks (legacy mode deleted, auth enforced, HTTP hardened) | ✅ |
| M1 storage (`store` interface, memory + DynamoDB, idempotency w/ TTL) | ✅ |
| M2 hot path (allocation-free, 89.14 ns/op, 0 allocs/op) | ✅ |
| M3 account plane (`accounts`+`otp` wired, isolation enforced) | 🟡 zero tests |
| M4 infrastructure (full LocalStack + Postgres + Redis + app + frontend stack runs) | ✅ |
| M5 proof (load harness + results, but only proven **on memory**, not DynamoDB) | 🟡 |

A full production-shaped environment now exists and is the thing left to prove under load:
50 real trains (real Tatkal quota composition, 4,378 berths) from `datameet/railways`, a
Postgres population of 50k synthetic users / 108k passengers / 91k consent rows, and the store
driven against LocalStack DynamoDB rather than the in-memory implementation.

**The honest gap** (see `AGENTS.md` §"Do this next"): every performance number so far was
measured on the in-memory store, single process, no infrastructure. The DynamoDB/Postgres/Redis
path and the frontend have not been proven end-to-end under real load. In order, the remaining
work is: (1) 50k load test against the full DynamoDB-backed stack, (2) real Playwright user
journey concurrent with that load, (3) enforce the real AC/non-AC Tatkal window timings instead
of the hackathon-mode forced-open flag, (4) wire `reports/loadtest-summary.json` into the
showcase so no numbers are hand-typed, (5) a `-bot-fraction` load mode that visibly demonstrates
bot win-rate collapsing under randomised ordering, (6) tests for `store`/`accounts`/`otp`
(currently zero), (7) a handful of known defects (stale hardcoded test date, missing
`TATKAL_WAVE_EVERY_MS` default, unevicted `feedLimiter`, fairness `ProgressiveFill` not yet on
the booking path).

JMeter evidence so far (local stack, not distributed): functional batches pass at small scale
(80/80, 60/60, 60/60, 1000/1000), sustained 5k run degrades in the tail (4,223/5,000), and 10k
fails outright. A true distributed 50k proof is still outstanding — this is the headline
remaining task.

## Frontend (`frontend/`)

Next.js app, "Platform 10 v2" — revamped from an 8-screen search/book flow into a 5-screen
scheduled one-tap product: `/` (Plans home — create a plan ahead of time), `/race/[planId]`
(countdown → verified-armed → one-tap pay → confirmed / suggester / waitlisted), `/pnr`, `/ops`,
`/waitlist`. Bot defence is a visible UI pillar (ArmedChip showing human-verification state,
`verificationRejects` metric, `frontend/tools/bot-drill.mjs` attack demo). Auth (login + CAPTCHA)
and booking are gated together — see `VIDEO_SCRIPT.md` for the seeded demo login
(`user_000001` / `demo-pass-2026`).

The v4 design system is now rolled out to the planner (app shell with a scrollable thread and pinned composer), race, plans, PNR, quick mode, ops, and waitlist screens via `AppHeader`, `lib/motion.ts` variants, and the shared primitives.

`API_CONTRACT.md` + `frontend/src/lib/contract.ts` (the law) define the integration; switch
between mock and live backend via `NEXT_PUBLIC_API_BASE` in `frontend/.env.local`.

## AI planner (Phase 2: "Say it. We plan it.")

**Platform 10 AI** is a conversational assistant on the planner screen (`/planner/[session]`),
not a form. It plans **tomorrow's** Tatkal trains only, in the traveller's own language, and
hands off to the existing race screen to actually book.

- **Say "Hi"** → a chatty greeting plus three suggestion chips (search a route, ask for Tatkal
  tips, best trains at 10:00). This is plain chat — zero tool calls.
- **Ask for Tatkal tips** → answered only from a fixed list baked into the prompt (window time,
  4-passenger cap, Aadhaar rule, refund rule, TQWL, Premium Tatkal, fare split). It never
  improvises a rule.
- **Ask for a trip** (e.g. "Bengaluru to Chennai tomorrow, chair car") → a
  "Thinking · Searching trains from New Delhi (NDLS) to Prayagraj Jn (ALD)" card, then
  "Found N trains" with train cards inline in the chat: Top Match plus one backup, class chips,
  which days the train runs, route & stops, and a **Book Tatkal** button that hands off to the
  race screen — the assistant itself never books.

**Brain**: Sarvam `sarvam-105b`, one model call per turn driving a single tool (`plan_trains`);
speech-to-text via Sarvam `saaras:v3`. English, Hindi and Gujarati, including Hinglish typed in
Latin script answered in kind.

**Guard rails that live in code, not the prompt** — the important line for judges:
- The journey date is always tomorrow, set by the server clock; no tool accepts a date from the
  model, and Tatkal opens exactly one day before travel, so tomorrow is the only day that makes
  sense.
- Origin and destination must both resolve against the real station list *and* appear in the
  traveller's own words before any search runs — a "never guess" check that also handles
  Hindi/Gujarati suffixes and misspellings. Class is optional and picked on the results cards,
  not asked upfront.
- The assistant never books, arms or pays — that stays a button the person presses.
- Every train, time, fare and delay figure on screen comes from the backend; replies are
  filtered sentence by sentence so no invented train number or off-limits date can slip through.

**Constraint handling, the example worth showing**: "mujhe delhi-prayagraj ki train chahiye jo
1hr se kam late chalti ho" returns 12310 Rajdhani (≈26 min average delay, 85% on time) as the top
match and 12394 Sampoorna Kranti (≈33 min) as the backup, in a Hinglish reply — trains over the
one-hour limit are dropped in code before ranking, not filtered by the model.

**What's real, what's simulated**: the 10 seed trains and their Tatkal seat counts are real;
delay, punctuality and confirmation-odds figures are synthetic estimates generated from published
averages and always labelled as estimates, on screen and in replies. The seed uses the old
station code `ALD` for Prayagraj — a data quirk, not a bug.

**Verification (as of 2026-09-05)**: 158 unit tests, typecheck and lint clean; the planner
end-to-end spec passes live. The first full live language-eval run scored 46/79 (mostly Gujarati
script-reply and "other day" cases) — fixes for those failure causes have landed since; a fresh
run is pending.

## Showcase (`showcase/`)

A separate, statically-exported Next.js app built purely for hackathon judges — no backend, no
auth, no live data fetching. Reads real measured artefacts (`reports/`, `docs/09-engineering.md`)
rather than hand-written numbers. Deployable to Vercel from the `showcase/` root.

## Running it

```bash
# Full local stack (LocalStack DynamoDB/S3/SQS, Postgres, Redis, app, frontend)
docker-compose up -d --build

# Production-shaped load environment (real trains, 50k synthetic users, DynamoDB-backed store)
docker-compose -f docker-compose.yml -f docker-compose.loadtest.yml up -d --build app

# Planner environment (compact 10-service seed, file-backed plans, hackathon mode)
# Pass the override explicitly: with any -f, compose stops auto-loading docker-compose.override.yml (the :8090 remap).
docker compose -f docker-compose.yml -f docker-compose.override.yml -f docker-compose.planner.yml up -d --build app

# Backend only / frontend only
cd backend && go run ./cmd/tatkal
npm --prefix frontend run dev

# Tests
cd backend && go test -race ./...
npm run e2e:test   # resets + rebuilds local stack, runs Playwright from e2e/
```

Note: With `docker-compose.override.yml`, the backend API is published on host port `:8090` (e.g. interactive Swagger docs at http://localhost:8090/docs).

Go 1.27, Python 3.12 and Node 24 are installed on this Windows host (verified 2026-09-03), so
`cd backend && go test ./...` runs natively. The Docker fallback still works:
```bash
docker run --rm -v <repo>/backend:/src -w /src golang:1.25-bookworm go test -race ./...
```

## Known environment quirk (this machine)

Host port 8080 is occupied by Oracle XE, so the merged `docker-compose.yml`'s `8080:8080`
mapping for `app` can collide. Use a `docker-compose.override.yml` (already present) to remap,
and rebuild (`docker compose build app && docker compose up -d app`) rather than leaving a stale
container serving old code on a leftover port mapping.

## Hard rules (do not violate)

- Never point any load generator at the real `irctc.co.in`.
- Never store an Aadhaar number, even hashed-adjacent metadata beyond a salted SHA-256 hash of
  it; no real UIDAI or payment gateway integration — everything is mocked.
- No secrets committed; config from env only.
- Dates are IST, schedules are UTC — a recurring source of 5.5-hour bugs.
- Synthetic user population must stay synthetic (DPDP/Aadhaar Act) even though train/route data
  is genuinely real.

## Where to look next

- Building Phase 2 (landing page + voice/multilingual AI planner) → `PRD.md`, then
  `docs/10-planner-build-notes.md`; research inputs in `docs/research/`
- Starting a technical review → `docs/09-engineering.md`
- About to touch storage → `docs/07-storage-architecture.md`
- About to touch the allocator → read the "Do not regress" table in `AGENTS.md` first
  (0 allocs/op on the booking path is a hard bar)
- Wondering what's broken → `CODEX-REVIEW.md`, then the "Known defects" list in `AGENTS.md`
- Recording/demoing → `VIDEO_SCRIPT.md` for the exact seeded login and URL states
