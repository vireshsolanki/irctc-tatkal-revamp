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
| **M0** clear the decks | 🟡 Hardening done; **cluster + legacy still present, auth missing** |
| **M1** storage | ✅ `store` interface + memory/DynamoDB, wired into booking, idempotency with TTL, `/healthz` warm-aware |
| **M2** hot path | ✅ Allocation-free, bounded settler pool, benchmarks green |
| **M3** account plane | 🟡 `accounts` + `otp` exist and `boundary_test.go` enforces isolation — **but zero tests** |
| **M4** infrastructure | 🟡 Dockerfile, compose (localstack 3.7 / postgres 16 / redis 7), deploy/init — **no Makefile** |
| **M5** proof | 🔴 Not started — no JMeter plans |

---

## Do this next — in order

### 1. 🔴 Finish M0 — it is the only thing left that is actively misleading
- **Delete `internal/cluster`** entirely, and its wiring in `main.go`. It simulates an ownership model that DynamoDB conditional writes made unnecessary. Anyone reading the repo will think it is real.
- **Delete `internal/booking/legacy.go` + tests**, the `mode` flag, `resolveMode`, the `case "legacy"` branch, `defaultMode`.
- Keep the comparison as `OrderPolicy` (`arrival` | `randomised`) on the one code path.

### 2. 🔴 Auth on privileged endpoints
`/tokens/issue` is unauthenticated. **Anyone can mint a token with any subject and any entitlement, which bypasses the entire identity layer the fairness thesis rests on.** Same for `/chart/freeze`.

Add an `adminOnly` middleware checking a key from env. Do not put token issuance on the public listener.

*(It does not block load testing — it makes testing easier. It absolutely blocks deployment.)*

### 3. 🔴 Tests for `internal/store`
`store` is now the source of truth for idempotency and the ledger and **has no tests at all**. Load-testing the DynamoDB path before this produces failures nobody can attribute.

Write **one suite that runs against both implementations** — memory and DynamoDB-on-LocalStack. Cover: claim/idempotency race under concurrency, TTL expiry, `ConditionalCheckFailedException` handled as a lost CAS, ledger append ordering, snapshot round-trip.

Do the same for `accounts` and `otp`.

### 4. 🟡 `feedLimiter` — unbounded map behind a global mutex
`api.go` `allowFeedRequest` never evicts keys and serialises every call. It only guards `/feed/availability`, so it does **not** block booking load tests — but fix it before load-testing the feed. Sharded buckets + periodic eviction, and a token bucket rather than a fixed window (a fixed window allows 2× the limit across a boundary).

### 5. 🔴 Wire the fairness mechanisms into the booking path
**`internal/queue` and `internal/fairness` exist but are not imported by `internal/booking`.** They are reachable only as standalone endpoints, so **`POST /bookings` is still first-come-first-served** — the fastest HTTP request wins the berth.

That makes **claims 2 and 3 unprovable** (`PLAN.md` §2): bots still gain from speed, and no station share is applied. See `docs/03-hld.md` §15.

- **② Randomised order** — assign a position at token issue, sign it into the token, admit in waves. This is the `OrderPolicy` (`arrival` | `randomised`) flag, which also restores the comparison legacy mode used to give us.
- **③ Station share** — run `ProgressiveFill` **once per shard per window** to produce a per-origin budget; the allocator decrements it before attempting a berth. Pre-computed, so it costs nothing on the hot path.

Neither is large. Both are the difference between a demo and the thesis.

**While you are in there, add the window beacon** (`docs/08-bot-defence.md` §3.3). The documented bot technique is pre-staging payloads before the window opens. Publish 32 random bytes at `GET /window/beacon` **at window open and never before**, require `SHA256(beacon ‖ token ‖ idempotency_key)` on every booking, and a pre-staged request becomes structurally invalid. Roughly an hour's work, and combined with randomised order it retires the whole documented playbook.

### 6. 🔴 M5 — JMeter plans + Makefile
T1–T8 from `PLAN.md` §13, plus the degradation run with Postgres and Redis stopped. `Makefile`: `up`, `test`, `bench`, `load`, `down`.

---

## Load testing — how to run it

**Booking load tests can start now** on the memory store. Nothing blocks them.

```bash
TATKAL_STORE_DRIVER=memory ./tatkal -addr :8080 -payment-latency 3s
```

> 🔴 **Always set `-payment-latency` to something realistic (2–5s).** At the default of 0 the settler pool never exercises backpressure. With real latency, 32 workers and a 1024 buffer will saturate and shed — **that is correct behaviour**, but you must see it happen and size the pool deliberately rather than discover it on stage.

Sequence: memory store first (proves claims 1, 2, 5 with no infrastructure) → write `store` tests → then LocalStack and the DynamoDB path.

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
