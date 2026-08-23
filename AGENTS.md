# AGENTS.md — working instructions

Read this before writing any code. Then read `PLAN.md`.

---

## What this is

A hackathon build: a fairer, correct replacement for IRCTC Tatkal seat allocation.

**Current state: documentation and design are complete. There is no code yet.** Your job is to build it.

| File | Read when |
|---|---|
| **`CODEX-REVIEW.md`** | **First. Open findings and the prioritised task list.** |
| **`PLAN.md`** | **Always. This is the spec.** |
| `docs/02-how-it-works.md` | You need to understand the existing system |
| `docs/03-hld.md` | You need architectural detail |
| `docs/01-research-dossier.md` | You need evidence for a claim |
| `docs/04`, `05`, `06` | Background: other countries, Indian compliance |

---

## The core idea, in 30 seconds

A berth is a **hotel room**. The legs between stations are **nights**. The same berth is deliberately sold to several passengers whose journeys do not overlap.

Store each berth as **one 64-bit word, one bit per leg**:

```
  legs:      NDLS──1──CNB──2──ALD──3──MGS──4──PNBE

  berth 25   occupancy = 0110      (CNB→MGS booked)
  request    ALD→PNBE  = 0011

  fits?      occ & mask == 0  ?    0110 & 0011 = 0010 ≠ 0  →  reject
  commit     occ |= mask            one atomic OR
```

Journey mask from stop `i` to stop `j` is `(1<<j) - (1<<i)`.

**This makes a double-booking unrepresentable rather than merely unlikely.** It is the whole point. Do not replace it.

---

## Decisions already made — do NOT re-litigate

These were argued out at length. Changing them silently wastes everyone's time.

| Decision | Rationale |
|---|---|
| **Go** for the core | Tight in-memory state machine, one binary |
| **Bitmask + CAS** for allocation | O(1), lock-free, correct by construction |
| **In-memory, no database in the hot path** | Whole national inventory ≈ 3 GB |
| **Sharded by `(train, date)`, single writer per shard** | Mirrors CONCERT since 1994. No distributed locks |
| **Randomised queue position**, not FCFS, not a full lottery | Kills the bot advantage with near-zero UX change |
| **No legacy application** | We build the best forward system. Comparison is a strategy flag on the same code path, not a second service |
| **DynamoDB for allocation** | Conditional writes = distributed CAS. See `docs/07-storage-architecture.md` |
| **Postgres + Redis for user accounts only** | Users, passengers, history, consent, OTP, session revocation |
| **Booking never touches Postgres or Redis** | The signed token carries identity; both may be down at 10:00 and bookings still succeed |
| **Two tiers: memory filter, DynamoDB commit** | ~99% of peak traffic is rejected in memory and never touches the network |
| **Servers hold only rebuildable cache** | So spot instances can be reclaimed at any moment |
| **Payment settled AFTER allocation** | Removes the lock-across-payment race |
| **Append-only WAL** for durability | No DB needed |

### Do NOT build

- Mutexes or locks in the allocation path
- A database, Redis, Kafka, ShardingSphere, or a service mesh
- A linked list of booked segments per berth
- A second write path for post-chart booking — it calls the same function
- Anything using merge sort for allocation (sorting is the wrong shape; see `PLAN.md` §3.4)

---

## Layout

```
cmd/tatkal/main.go       server entrypoint; --mode=legacy|revamp
internal/inventory/      train model, stops, legs, mask construction
internal/alloc/          THE CORE: bitmask fit + CAS commit
internal/queue/          randomised queue position (seeded Fisher–Yates)
internal/fairness/       max-min progressive filling, Jain's index
internal/booking/        orchestrator / saga
internal/payment/        mock gateway (tunable latency + failure) + settlement
internal/token/          signed pre-issued booking tokens
internal/api/            HTTP handlers
internal/metrics/        counters + the invariant checker
testdata/                seed trains
jmeter/                  .jmx plans T1–T8
```

---

## Build order

**Strictly P0 first. Do not start a P1 item while any P0 is open.** Full task list in `PLAN.md` §8.

### P0
1. Train model — profile, stops, legs, berths; 3 seed trains in `testdata/`
2. **`internal/alloc`** — bitmask fit + CAS commit, sharded by `(train,date)`
3. **Invariant checker** — scans all berths, asserts zero overlap. *This is the demo.*
4. Legacy mode — FCFS + lock held across payment + 3-minute timeout
5. Mock payment gateway — configurable latency and failure rate
6. Async payment saga — commit → settle → compensate, with idempotency keys
7. Token service — signed pass, pre-issued, entitlement in claims
8. Randomised queue position
9. Availability API — popcount over leg columns
10. JMeter suites T1–T8
11. Metrics endpoint — req/s, allocations, rejects, oversells, tickets sold

### P1
Berth-selection strategies (`random`/`first-fit`/`best-fit`) · max-min filling · Jain index · dashboard · fragmentation visualiser · draw verification · public availability feed

---

## Start here

**Task 2 + 3 together.** Write `internal/alloc/alloc.go` and its test.

```go
type Inventory struct {
    berths  []uint64 // occupancy: one bit per leg, one word per berth
    legFree []int64  // berths still free on each leg — for O(1) reject
    legs    int
}

func Mask(i, j int) uint64      // (1<<j) - (1<<i)
func (inv *Inventory) Book(mask uint64) int  // berth index, or -1
```

`Book` must:
1. **Fast-reject first** — if any leg in `mask` has `legFree == 0`, return -1 without touching a berth. This is 99% of peak traffic.
2. Scan berths; for each, `atomic.Load` then `CompareAndSwap` on `occ|mask`. On CAS failure, re-read and retry that berth.
3. Decrement `legFree` for each leg on success.

Reference implementation is in `PLAN.md` §3.1.

**The test that matters:** hammer one train from **10,000 goroutines** with random origin–destination pairs, then assert:

```
for every berth, for every pair of bookings on it:
    maskA & maskB == 0        // zero overlap violations, always
sum(bookings) == sum(popcount(occupancy)) / legs_per_booking   // no lost updates
```

This test is JMeter scenario T1's assertion in unit form. **It must be green before anything else is built.**

---

## Conventions

- Standard Go layout; `gofmt`; no external deps in `internal/alloc`
- Table-driven tests; **always run `go test -race`**
- Comment *why*, not *what* — the bitmask trick needs a why-comment, a getter does not
- Keep `internal/alloc` dependency-free and small enough to read on a slide. It is the thing judges will scrutinise.

---

## Hard rules

> ### Never point a load generator at irctc.co.in
>
> **Every test runs against our own mock system.** Load-testing real IRCTC breaches their Terms & Conditions, sits in IT Act / CERT-In territory, and is pointless anyway — Railways blocked 60.43 billion bot requests in six months.
>
> We are building the **defence**, not the weapon.

- No real Aadhaar / UIDAI integration — mocked. Never store an Aadhaar number anywhere.
- No real payment gateway — mocked.
- Never commit secrets, tokens, or credentials.

---

## Definition of done for the demo

One binary, two modes, the same JMeter load against both, producing five numbers:

| # | Claim | Metric |
|---|---|---|
| 1 | Zero oversell | legacy `>0`, ours **`=0`** |
| 2 | Bots gain nothing | bot win-rate → fair share |
| 3 | Fair across stations | Jain's index ~0.3 → ~0.95 |
| 4 | More passengers, same train | tickets sold **+X%** |
| 5 | Nobody worse off | tickets sold ≥ FCFS baseline (**build-breaking gate**) |

**The comparison is the product.** A booking site that merely works proves nothing — IRCTC already works most of the time. Build the legacy mode with equal care, because it is what makes the delta visible.
