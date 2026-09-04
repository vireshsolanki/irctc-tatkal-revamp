# AGENTS.md — working instructions

Read this before writing any code.

---

## What this is

A production-grade, fairer replacement for IRCTC Tatkal seat allocation.

**State (reviewed 2026-08-24): the allocation core is proven and fast. Storage, account plane and deploy scaffolding are in. Five items remain before load testing the full stack.**

Measured on the current tree, not estimated:

```
  10,000 concurrent goroutines, 1,200 berths   →  0 overlap violations, 0 lost updates
  BenchmarkBookParallel     89.14 ns/op    0 B/op    0 allocs/op
  BenchmarkFastReject        0.65 ns/op    0 B/op    0 allocs/op
  End-to-end: availability → book → async settle → confirmed → ledger reconciled  ✅
```

**The allocator is ~3 orders of magnitude faster than the 50k/s target. It is not the bottleneck. Do not "optimise" it further — protect it instead (§Do not regress).**

| File | Read when |
|---|---|
| **`CODEX-REVIEW.md`** | **First. Open defects, prioritised.** Sections 6–8 are superseded — read the banners |
| **`docs/07-storage-architecture.md`** | **Before touching storage. This changed everything.** |
| **`PLAN.md`** | Always. The spec. §7 is infrastructure |
| `docs/02-how-it-works.md` | Understanding the domain |
| `docs/03-hld.md` | Architectural detail |
| `docs/05-india-compliance.md` | Aadhaar / DPDP obligations |

---

## The core idea, in 30 seconds

A berth is a **hotel room**. The legs between stations are **nights**. The same berth is sold to several passengers whose journeys do not overlap.

Store each berth as **one 64-bit word, one bit per leg**:

```
  legs:      NDLS──1──CNB──2──ALD──3──MGS──4──PNBE

  berth 25   occupancy = 0110      (CNB→MGS booked)
  request    ALD→PNBE  = 0011

  fits?      occ & mask == 0  ?    0110 & 0011 = 0010 ≠ 0  →  reject
  commit     occ |= mask            one atomic OR
```

Journey mask from stop `i` to stop `j` is `(1<<j) - (1<<i)`.

**A double-booking is unrepresentable, not merely unlikely.** Do not replace this.

---

## Two tiers — the most important thing to internalise

```
   50,000 requests at 10:00:00
        ↓
   TIER 1  in-memory bitmap    → rejects ~99%, no network, nanoseconds
        ↓  a few hundred survive
   TIER 2  DynamoDB conditional write → authoritative commit, ~5 ms
        ↓
   ~100 succeed (the berths that exist)
```

**Memory is a hint. DynamoDB is truth.** A stale cache wastes an attempt; it can never double-book, because the condition expression is the gate.

A DynamoDB conditional write is a compare-and-swap evaluated **globally** rather than within one process. That is why multiple allocator tasks are safe and `internal/cluster` is being deleted.

---

## Decisions already made — do NOT re-litigate

| Decision | Rationale |
|---|---|
| **Go**, stdlib-first | Tight in-memory state machine, one binary |
| **Bitmask + CAS** in memory | O(1), lock-free, correct by construction |
| **DynamoDB conditional write** as the durable commit | Distributed CAS; makes horizontal scale safe |
| **DynamoDB Streams** as the log | No separate WAL needed |
| **Postgres + Redis for the account plane only** | Users, passengers, history, consent, OTP, session revocation |
| 🔴 **Booking never touches Postgres or Redis** | The signed token carries identity. Both may be down at 10:00 and bookings still succeed |
| **Randomised queue position**, not FCFS, not a lottery | Kills the bot advantage with near-zero UX change |
| **No legacy application** | Comparison is a strategy flag on one code path |
| **On-demand compute during windows, Spot off-window** | AWS does not substitute on-demand when Spot is unavailable |
| **App tier holds only rebuildable cache** | Any node can be killed at any time |

### Do NOT build

- Locks or mutexes in the allocation path
- Redis or Postgres calls anywhere in the booking commit path
- A distributed lock per berth (the conditional write already is one)
- A shard router, ownership lease, or allocator startup guard — **conditional writes made these unnecessary**
- `internal/cluster` — delete it, do not fix it
- Merge sort for allocation (sorting is the wrong shape; `PLAN.md` §3.4)
- The AWS SDK inside `internal/alloc`

---

## Layout

```
backend/
  cmd/tatkal/main.go       entrypoint; role via TATKAL_ROLE env
  internal/inventory/      train model, stops, legs, mask construction
  internal/alloc/          TIER 1: in-memory bitmap filter. NO SDK IN HERE
  internal/store/          TIER 2: Store interface — DynamoDB + memory impls
  internal/accounts/       Postgres user management (account plane)
  internal/otp/            Redis OTP + session revocation (account plane)
  internal/queue/          randomised queue position
  internal/fairness/       max-min progressive filling, Jain's index
  internal/booking/        orchestrator / saga
  internal/payment/        mock gateway + settlement
  internal/token/          signed booking tokens
  internal/api/            HTTP handlers
  internal/metrics/        counters + invariant checker
Dockerfile                 (repo root)
docker-compose.yml         (repo root) localstack + postgres + redis + app
deploy/
  init/localstack/         table bootstrap, SQS, DDB seed, ECS stack
  init/postgres/           schema + seed
  localstack/              ecs-fargate-stack.yml
  terraform/               ← TO CREATE: ECS, ALB, DynamoDB, RDS, ElastiCache, schedules
jmeter/                    ← TO CREATE: T1–T8 plans
Makefile                   ← TO CREATE: up · test · bench · load · down
```

---

## Where we are

| Milestone | Status |
|---|---|
| **M0** clear the decks | ✅ `cluster` + legacy deleted, auth enforced, HTTP hardened |
| **M1** storage | ✅ `store` interface + memory/DynamoDB, idempotency with TTL, `/healthz` warm-aware |
| **M2** hot path | ✅ Allocation-free (**89.14 ns/op, 0 allocs/op**), bounded settler pool |
| **M3** account plane | 🟡 `accounts` + `otp` wired, `boundary_test.go` enforces isolation — **still zero tests** |
| **M4** infrastructure | ✅ Full stack runs: LocalStack (DynamoDB/Streams/S3/SQS), Postgres, Redis, app, frontend |
| **M5** proof | 🟡 Load harness + results at 10k/20k **on memory only** — see §Next |

### The production environment now exists — use it

```bash
docker-compose -f docker-compose.yml -f docker-compose.loadtest.yml up -d --build app
```

| Component | State |
|---|---|
| **Trains** | `backend/testdata/trains-prod/` — **50 real trains** from [datameet/railways](https://github.com/datameet/railways), **real Tatkal quota** (SL 10%/coach, 3A+CC 6/coach, 2A 4/coach, no 1A), **4,378 berths, 3,175 stations, 17 zones** |
| **Also available** | `trains-real/` — 300 trains at full-rake inventory, for throughput rather than scarcity |
| **Users** | Postgres loaded: **50,006 users · 107,974 passengers · 91,042 consent records · 72,839 booking history rows · 41,044 KYC-verified** |
| **Store** | `TATKAL_STORE_DRIVER=dynamodb` against LocalStack — **the real path, not memory** |
| **Policy** | `order=randomised`, `TATKAL_WAVE_SIZE=4`, `TATKAL_WAVE_EVERY_MS=200` |
| Endpoints | app `:8080` · frontend `:3000` · LocalStack `:4566` |

Regenerate either dataset with `deploy/data/generate_trains.py`; regenerate the population with `deploy/data/generate_users.py`.

> **On "real" user data.** The trains, stations, routes, distances and class composition are genuinely real. The *people* are realistic synthetic identities, and must stay that way — seeding actual passenger PII would breach the DPDP Act and the Aadhaar Act. **Aadhaar is stored only as a salted SHA-256 hash; the number is never generated.** What is real is the shape: regional name distributions, valid Indian mobile prefixes, family group sizes, KYC/consent distributions, and history against the real trains.

---

## Do this next — in order

> **The honest gap.** Every number in `docs/09-engineering.md` was measured on the **in-memory store, single process, no infrastructure**. The DynamoDB / Postgres / Redis path has never been load-tested, and the frontend has never been driven end-to-end under load. Tasks 1 and 2 close that.

### 1. 🔴 50k load test on the FULL stack

The environment is up and configured (§Where we are). Run against `:8080`, which is **DynamoDB-backed**, not memory.

```bash
cd backend && go run ./cmd/loadgen \
  -url http://localhost:8080 -users 50000 -trains testdata/trains-prod \
  -train-pool 50 -concurrency 4000 -ramp-ms 10000 \
  -out ../reports/loadtest-50k-dynamodb.json
```

**`-concurrency` is not optional at this scale.** Logical users are decoupled from sockets on purpose: one goroutine per user exhausts the client's ephemeral ports around 20k (`cannot assign requested address`) and you end up measuring your own socket budget instead of the server. Keep concurrency ≤ 4000 and raise `-ramp-ms` rather than raising concurrency.

What to capture, in order of importance:

1. **`duplicatePnrs` must be 0.** This is the whole correctness claim, now across a *distributed* CAS rather than an in-process one.
2. **Failure mix.** `backpressure` is designed behaviour. `server_error` or `transport_error` are not — investigate before reporting.
3. **Where DynamoDB latency lands** vs the ~5 ms design assumption, and whether LocalStack throttles.
4. **p50/p95/p99** for arm and book separately.

Then repeat with **Postgres and Redis stopped** (`docker-compose stop postgres redis`). **Bookings must still succeed** — the signed token carries identity, so the booking path never queries the account plane. If a booking test fails, something crept into the hot path and that is a P0 defect.

### 2. 🔴 End-to-end through the real frontend

Playwright already exists (`e2e/`, `showcase/e2e/`). Frontend is on `:3000` against the live stack.

Drive a **real user journey through the UI** — browse trains, pick a journey, arm, book, see the PNR — while the 50k load runs underneath. That is the test nobody has done: the API holds up under load, but we have never confirmed a human can still complete a booking while it does.

**Do not put login flows in the docs.** Exercise them in tests; keep them out of published documentation.

### 3. 🔴 Model the real Tatkal windows

Currently `TATKAL_HACKATHON_MODE=true` forces the window open, which is fine for a load run and wrong as a product model. Implement the real shape:

| Window | Opens | Duration | Who |
|---|---|---|---|
| **AC** (2A/3A/CC/EC) | 10:00 IST | 10 minutes | public |
| **Non-AC** (SL/FC/2S) | 11:00 IST | 10 minutes | public |
| Agent / private-player window | after the public window closes | — | authorised agents |

The 30-minute agent embargo already exists in policy (`docs/01-research-dossier.md` §2.6) — make it enforced, not documented. A load scenario should run all three phases back to back so the graphs show the AC burst, the lull, the non-AC burst, then agent traffic.

### 4. 🔴 Wire the results into the showcase app

`reports/loadtest-summary.json` is the contract — ~55 KB, already shaped for graphing. Every report carries `timeline` (40 buckets), `latencyHistogram`, `failures` by cause, `byOffice`, `byTrain`, `byLegSpan`, and `fairness.winnersByArrivalDecile`.

Rebuild it after any run with `python3 deploy/data/summarise_reports.py`. **Do not hand-write numbers into the app** — read the JSON, so the showcase can never drift from what was actually measured.

### 5. 🔴 Show the bot defence working, not just described

Add a `-bot-fraction` mode to `loadgen` that makes some cohort behave like the documented tout software: pre-staged payloads, many identities driven from one operator, requests fired in the first milliseconds. Then graph:

- **Bot win-rate under `order=arrival` vs `order=randomised`** — the whole thesis in one chart
- **Beacon rejections** — pre-staged requests are structurally invalid (`docs/08-bot-defence.md` §3.3)
- **Entitlement exhaustion** — one identity, one budget

The framing that matters: *we did not out-run the bots, we removed the thing they are for.*

### 6. 🟡 Tests for `internal/store`, `accounts`, `otp`
All three still have **zero tests**, and `store` is now the source of truth for idempotency and the ledger. One suite, run against both the memory and DynamoDB implementations: idempotency race under concurrency, TTL expiry, `ConditionalCheckFailedException` treated as a lost CAS, ledger ordering, snapshot round-trip.

### 7. 🟡 Known defects
- **`TestPnrRoundTripAcrossGatewayInstances` fails** — hardcodes journey date `2026-08-28`, which has now arrived. Use relative dates.
- **`TATKAL_WAVE_EVERY_MS` has no default**, so `waveEvery == 0` and the admission gate admits everyone — randomised ordering is silently inert. Give it a default, and derive `waveSize` from the shard's berth count rather than a constant.
- **`feedLimiter`** is an unevicted map behind a global mutex, fixed-window (allows 2× across a boundary). Only guards `/feed/availability`, so it does not block booking load — fix before load-testing the feed.
- **Max–min `ProgressiveFill` is still not on the booking path**, so per-station fairness remains unproven. Run it once per shard per window to produce a per-origin budget the allocator decrements.

---

## Load testing — how to run it

```bash
# Full stack (DynamoDB + Postgres + Redis) — the real path
docker-compose -f docker-compose.yml -f docker-compose.loadtest.yml up -d --build app
cd backend && go run ./cmd/loadgen -url http://localhost:8080 -users 50000 \
  -trains testdata/trains-prod -train-pool 50 -concurrency 4000 -ramp-ms 10000 \
  -out ../reports/loadtest-50k-dynamodb.json

# Rebuild the showcase feed
python3 deploy/data/summarise_reports.py
```

> 🔴 **Set `-payment-latency` on the server to something realistic (2–5s)** when testing backpressure. At the default of 0 the settler pool never saturates, so 32 workers looks perfectly healthy right up until it isn't.

**Two sizing rules learned the hard way, both in `docs/09-engineering.md` §8:**

1. **Wave size is tuned against inventory, not traffic.** With ~35 Tatkal berths per shard, a wave of 128 consumes everything in wave one and randomisation changes nothing. Measured: winners from the earliest 10% of arrivals went 100% → 85.8% → **11.4%** as the wave shrank.
2. **Concurrency is tuned against the client's socket budget**, not the user count.

---

## Do not regress

The numbers below are the bar. Any change that moves them the wrong way is a defect, not a trade-off.

| Guard | Requirement |
|---|---|
| **Allocations on the booking path** | **0 allocs/op.** Keep a `-benchmem` benchmark in CI |
| Overlap violations under concurrency | **Exactly 0**, always |
| `internal/alloc` dependencies | **stdlib only.** No AWS SDK, ever |
| Booking path imports | Must not reach `accounts` or `otp` — `boundary_test.go` enforces this |
| Goroutines | Bounded. Never `go` per request |
| In-memory maps | Bounded or TTL'd. Never unbounded |

If you need to touch `internal/alloc`, run the benchmarks before and after and put both numbers in the PR description.

## Conventions

- `gofmt`; standard layout; stdlib-first
- **AWS SDK only in `internal/store`.** `internal/alloc` stays dependency-free
- Table-driven tests; **always `go test -race`**
- Unit tests use the in-memory `Store`; integration tests use LocalStack
- Config from env, never hardcoded. `AWS_ENDPOINT_URL` switches local vs real
- Comment *why*, not *what*
- Every external call takes a `context.Context` with a timeout

---

## Hard rules

> ### Never point a load generator at irctc.co.in
> Every test runs against our own system. Load-testing real IRCTC breaches their Terms & Conditions and sits in IT Act / CERT-In territory. Railways blocked 60.43 billion bot requests in six months — we are building the **defence**, not the weapon.

- **No secrets in code or committed files.** Env only
- **Never store an Aadhaar number** — DPDP and the Aadhaar Act both prohibit it
- No real UIDAI or payment gateway — mocked
- Dates are **IST**, schedules are **UTC**. Getting this wrong costs 5½ hours

---

## Definition of done

Five numbers, produced by JMeter against the real system:

| # | Claim | Metric |
|---|---|---|
| 1 | Zero oversell | **exactly 0** overlap violations |
| 2 | Bots gain nothing | bot win-rate → fair share |
| 3 | Fair across stations | Jain's index ~0.3 → ~0.95 |
| 4 | More passengers, same train | tickets sold **+X%** |
| 5 | Nobody worse off | tickets sold ≥ arrival-order baseline |

Plus two production gates:

| Gate | Requirement | Current |
|---|---|---|
| **Survives 50k req/s** | 0 allocs/op; bounded goroutines; no unbounded map | ✅ core proven; ⚠️ end-to-end untested |
| **Survives losing the account plane** | Postgres + Redis stopped, T1–T8 still green | 🔴 untested |
| **Storage layer correctness** | `store` suite green on memory *and* LocalStack | 🔴 no tests exist |

---

# Repository layout — hackathon submission (frontend + backend)

The Next.js Tatkal-booking frontend lives in `frontend/`. All build rules,
design context, and the verification protocol are in `frontend/AGENTS.md`;
read it (and the `frontend/context/` files it points to) before touching
frontend code. Run every frontend command (`pnpm dev`, `typecheck`,
`verify`, ...) from `frontend/`.

`API_CONTRACT.md` at the repo root is the frontend <-> backend contract
(endpoints, schemas, error envelope, latency budgets). The typed source of
truth is `frontend/src/lib/contract.ts`; the backend must match it.

Rules: keep frontend files inside `frontend/`, keep the contract and this
file at root, and do not duplicate config between the two trees.

---

# Phase 2 — landing page + AI planner (read before touching planner, landing, or voice code)

- **Status pointer**: `docs/10-planner-build-notes.md` §14 and `PRD.md` §12 list what landed on 2026-09-03/04.
- **Stack command & API docs**: Start backend in planner mode from run-book (`docs/11-demo-runbook.md` §1):
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.override.yml -f docker-compose.planner.yml up -d --build app
  ```
  Pass the override file explicitly: once any `-f` is given, compose no longer auto-loads `docker-compose.override.yml`, which prevents host port 8080 conflicts. Interactive OpenAPI documentation lives at http://localhost:8090/docs.
- **Frontend commands**:
  - `npm run test` (vitest)
  - `npm run typecheck`
  - `npm run lint`
  - `npm run verify` / `node tools/verify-subset.mjs <prefix>` (needs a running dev server; `VERIFY_BASE_URL`)
  - `node evals/validate.mjs`
  - `npm run evals` (needs the key and the dev server)
  - `npm run check:secrets` after `next build`
- **Four switches**: `AGENT_MOCK` / `AGENT_DISABLED` / `STT_DISABLED` / `NEXT_PUBLIC_STT_DISABLED`.
- **Hard rules that stay**:
  - Planner is **read-only**: no tool may book, arm, pay, save, or touch the wallet. The 10:00 booking path (`/race`, `/api/arm`, `/api/book`) must never depend on the LLM or on Sarvam.
  - **Tomorrow-only** and **ask-never-guess** are enforced in `src/agent/guards.ts` and `tools.ts` (never add a date parameter to a tool).
  - The Sarvam key is **server-only** (ESLint rule + bundle check). Never prefix with `NEXT_PUBLIC_`.
  - **Do not call the Sarvam MCP** (read `docs/research/sarvam-reference.md`).
  - Keep `internal/alloc` and `internal/booking` free of new imports (`boundary_test.go` and allocator benchmarks remain the bar).

### Working with agents

Work on one package per job with an explicit owned-paths list. Run the checks named above before reporting. Never commit.
