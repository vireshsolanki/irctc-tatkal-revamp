# AGENTS.md — working instructions

Read this before writing any code.

---

## What this is

A production-grade, fairer replacement for IRCTC Tatkal seat allocation.

**State: a working prototype exists in `backend/` (5,521 lines, tests green). It is not production-ready.** Your job is to take it there.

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
deploy/
  Dockerfile               multi-stage, static, one image
  docker-compose.yml       localstack + postgres + redis + app
  init/                    LocalStack table + seed bootstrap
  terraform/               ECS, ALB, DynamoDB, RDS, ElastiCache, schedules
jmeter/                    T1–T8 plans
```

---

## Build order — production

**Strictly in order. Do not start a milestone while the previous one is open.**

### M0 — clear the decks
1. **Delete `internal/cluster`** and its wiring in `main.go`
2. **Delete `internal/booking/legacy.go` + tests**, the `mode` flag, `resolveMode`, the `case "legacy"` branch, `defaultMode`
3. Add `OrderPolicy` (`arrival` | `randomised`) so the comparison survives as a flag
4. Auth on `/tokens/issue`, `/cluster/*` (now gone), `/chart/freeze` — `CODEX-REVIEW.md` §4.1–4.2
5. Request body limits + array caps — §4.3
6. HTTP server timeouts + graceful SIGTERM shutdown — §4.4
7. Reject empty/over-long idempotency keys; verify token **before** `LoadOrStore` — §5.1–5.2

### M1 — storage (the big one)
8. `internal/store` with a `Store` interface; **in-memory impl first**, so tests stay fast
9. DynamoDB impl: berth items keyed `T#<train>#<date>#<class>#B#<berth>` — **berth in the partition key**
10. Conditional write commit; treat `ConditionalCheckFailedException` exactly like a failed CAS — continue the scan
11. Replace `internal/wal` with `store`
12. Idempotency as DynamoDB items with TTL — **supersedes the §3.1 reaper entirely**
13. Ledger as DynamoDB items
14. S3 snapshot write + cold-start restore; Streams replay to catch up
15. `/healthz` reports **warm/ready**, not a constant `true`

### M2 — hot path performance
16. Allocation-free `BookWithStrategy`, bounded passes, randomised start offset — §3.3
17. Allocation-free `Available()` — §3.3
18. Bounded settlement worker pool with backpressure → `503 Retry-After` — §3.2
19. `BenchmarkBookParallel` with `-benchmem`. **Target: 0 allocs/op**
20. Reject-ratio metric — tier 1 must filter ~99%, and it is what keeps the DynamoDB bill sane

### M3 — account plane
21. `internal/accounts` — Postgres: users, passenger master list, booking history, consent + audit
22. `internal/otp` — Redis: Aadhaar OTP challenges, session revocation denylist, login throttle
23. Never store an Aadhaar number. Salted hash or UIDAI reference only
24. **Assert the boundary in code**: booking path must not import `accounts` or `otp`

### M4 — infrastructure
25. `deploy/Dockerfile` — multi-stage, static, non-root
26. `deploy/docker-compose.yml` — LocalStack (DynamoDB, Streams, S3) + Postgres + Redis
27. `deploy/init/` — create table, enable Streams and TTL, seed trains
28. Terraform: ECS services by role, ALB, DynamoDB with explicit `WarmThroughput`, RDS, ElastiCache
29. Scheduled scaling — **09:30 IST = 04:00 UTC**, on-demand during windows (`PLAN.md` §7.5)
30. Makefile: `up`, `test`, `bench`, `load`, `down`

### M5 — proof
31. JMeter T1–T8 (`PLAN.md` §13)
32. **Degradation test: stop Postgres and Redis, T1–T8 must still pass.** If a booking test fails, something crept into the hot path
33. Fairness metrics: Jain's index, reject ratio, tickets sold

---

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

| Gate | Requirement |
|---|---|
| **Survives 50k req/s** | 0 allocs/op on the booking path; bounded goroutines; no unbounded map |
| **Survives losing the account plane** | Postgres + Redis stopped, T1–T8 still green |
