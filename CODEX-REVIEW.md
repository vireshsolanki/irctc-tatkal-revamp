# Code Review — round 1

**Reviewed:** `backend/` @ 5,521 lines, 15 packages
**Status:** `go vet` clean · `go test -race ./...` all green · zero external dependencies
**Read this with `AGENTS.md` and `PLAN.md`. Work the task list in §10 top-down.**

---

## 1. Verdict

**The core is right.** `internal/alloc` implements the leg-bitmap model correctly, the CAS commit is sound, `CheckInvariants` recomputes leg counters from occupancy rather than trusting them, and `Mask` handles the 64-leg edge case. Package boundaries are clean and the test suite is real. Zero external dependencies is exactly right.

**It will not survive 50,000 req/s, and it is not safe to deploy on more than one ECS task.** Those are different problems and both are fixable, but neither is a tuning exercise.

| Area | State |
|---|---|
| Allocation correctness (single process) | ✅ Sound |
| Test discipline | ✅ Good |
| Memory behaviour under load | 🔴 **Unbounded — OOM in minutes** |
| Goroutine behaviour under load | 🔴 **Unbounded — ~1.5M goroutines at target** |
| Horizontal scale-out | 🔴 **Invariant breaks across processes** |
| Auth on privileged endpoints | 🔴 **Absent** |
| HTTP hardening | 🔴 **No timeouts, no body limits** |

---

## 2. Scope change — remove legacy mode

**Decision from the product owner: we are not building the legacy system.** The goal is the best forward system, not a re-creation of the old one.

Delete:
- `internal/booking/legacy.go`, `legacy_test.go`
- `LegacyService` from `cluster.buildNode` and `cmd/tatkal/main.go`
- The `mode` flag, `resolveMode`, and the `case "legacy"` branch in `api.handleBook`
- `defaultMode` from `App`

**Keep the delta provable at zero cost.** We still need to show that fairness and correctness beat the status quo. Do it inside the allocator, not with a second application:

```go
// Comparison is a strategy flag on the SAME code path — not a second service.
type OrderPolicy string
const (
    OrderArrival    OrderPolicy = "arrival"    // models FCFS: first request wins
    OrderRandomised OrderPolicy = "randomised" // our design
)
```

`alloc.Strategy` already does this for berth selection. Extend the same idea to queue ordering. One binary, one code path, a config flag — and every claim in `PLAN.md` §2 stays measurable.

> Update `PLAN.md` §1 and §14 to drop "MODE=legacy" and describe the strategy-flag comparison instead.

---

## 3. 🔴 P0 — the three things that break at 50k

### 3.1 `sync.Map` records grow forever

`internal/booking/revamp.go:81` — every booking is stored in `s.records` and **nothing ever deletes it.** Same for `s.waitlists`, and `api.feedLimiter` never evicts a key.

At 50k req/s, each record holding a `Ticket` + mutex + channel + `sync.Once`:

```
  50,000 records/sec × ~250 bytes ≈ 12.5 MB/sec ≈ 45 GB/hour
```

**The process dies in minutes.** This is the single hardest blocker.

**Fix:** give records a TTL and sweep them.

```go
type bookingRecord struct {
    // ... existing fields
    createdAt time.Time
}

// Run once at service start.
func (s *RevampService) startReaper(ctx context.Context, ttl time.Duration) {
    ticker := time.NewTicker(ttl / 4)
    go func() {
        defer ticker.Stop()
        for {
            select {
            case <-ctx.Done():
                return
            case now := <-ticker.C:
                s.records.Range(func(k, v any) bool {
                    rec := v.(*bookingRecord)
                    select {
                    case <-rec.done: // only reap settled records
                        if now.Sub(rec.createdAt) > ttl {
                            s.records.Delete(k)
                        }
                    default:
                    }
                    return true
                })
            }
        }
    }()
}
```

TTL should exceed the settlement window — 15 minutes is reasonable. Apply the same treatment to `waitlists` and `feedLimiter`.

**Longer term:** idempotency records belong in Postgres or Redis with native TTL, not in process memory — see §7 and §8. Records held in memory also vanish on task restart, so a client retry after a deploy re-books and double-charges.

### 3.2 One goroutine per booking, each holding a 30-second timeout

`revamp.go:144` and `waitlist.go:166` launch `go s.settle(...)` per booking, and each blocks on the payment gateway for up to `settlementTimeout` (currently 30s).

```
  50,000 bookings/sec × 30s settlement = 1,500,000 concurrent goroutines
  × ~8 KB minimum stack                ≈ 12 GB of stacks alone
```

**Fix:** a bounded worker pool fed by a buffered channel. Backpressure when full — reject with `503` and a `Retry-After`, which is honest, rather than accepting work we cannot complete (`PLAN.md` §11).

```go
type RevampService struct {
    // ...
    settleQueue chan settleJob
}

func (s *RevampService) startSettlers(ctx context.Context, workers int) {
    for i := 0; i < workers; i++ {
        go func() {
            for {
                select {
                case <-ctx.Done():
                    return
                case job := <-s.settleQueue:
                    s.settle(job.record, job.shard, job.req)
                }
            }
        }()
    }
}
```

Size the pool from the gateway's real concurrency limit, not from request rate. Make `workers` and queue depth configurable and expose both as metrics.

### 3.3 Allocation and availability both allocate on every call

**`alloc.candidates()` (`alloc.go:268`) builds a slice of every free berth on every `Book` call.** For `StrategyFirstFit` — the default — it materialises the entire list and then returns `candidates[0]`. At 50k req/s × 1,200 berths × 24 bytes that is over **1 GB/s of garbage**.

Worse, the outer `for` loop at `alloc.go:101` **recomputes the whole candidate list** whenever the chosen berth loses its CAS. Under contention with `StrategyBestFit`, every goroutine picks the *same* best berth, all but one fail, and all of them rebuild the list. That is O(N²) work and a livelock risk exactly at peak.

**Fix:** make first-fit allocation-free and early-returning, and scan-with-score for best-fit without materialising a slice.

```go
func (inv *Inventory) BookWithStrategy(mask uint64, strategy Strategy, seed int64) int {
    if inv == nil || mask == 0 || mask>>inv.legs != 0 {
        return -1
    }
    for leg := 0; leg < inv.legs; leg++ {
        if mask&(uint64(1)<<leg) != 0 && atomic.LoadInt64(&inv.legFree[leg]) == 0 {
            return -1
        }
    }

    const maxPasses = 3
    for pass := 0; pass < maxPasses; pass++ {
        // Start each pass at a different offset so concurrent callers diverge
        // instead of all colliding on berth 0 (or on the same "best" berth).
        start := int(uint64(seed)+uint64(pass)) % len(inv.berths)

        bestBerth, bestScore := -1, -1
        for n := 0; n < len(inv.berths); n++ {
            i := (start + n) % len(inv.berths)
            occ := atomic.LoadUint64(&inv.berths[i])
            if occ&mask != 0 {
                continue
            }
            if strategy != StrategyBestFit {
                if atomic.CompareAndSwapUint64(&inv.berths[i], occ, occ|mask) {
                    inv.decrementLegs(mask)
                    return i // first-fit / random: take it, zero allocation
                }
                continue // lost the race, keep scanning — do NOT restart
            }
            if s := bits.OnesCount64(occ); s > bestScore {
                bestBerth, bestScore = i, s
            }
        }

        if strategy == StrategyBestFit && bestBerth >= 0 {
            occ := atomic.LoadUint64(&inv.berths[bestBerth])
            if occ&mask == 0 &&
                atomic.CompareAndSwapUint64(&inv.berths[bestBerth], occ, occ|mask) {
                inv.decrementLegs(mask)
                return bestBerth
            }
            continue // contended: one more pass, bounded
        }
        if strategy != StrategyBestFit {
            return -1 // full scan found nothing
        }
    }
    return -1
}
```

Key changes: **zero allocation**, losing a CAS continues the scan instead of restarting it, passes are bounded so there is no livelock, and the randomised start offset spreads concurrent callers across the berth array instead of funnelling them onto the same word.

**`Available()` (`alloc.go:147`) calls `Snapshot()`, which allocates a full copy.** The read path runs ~27× the write path — this is the second-largest garbage source. Count in place:

```go
func (inv *Inventory) Available(mask uint64) int {
    if inv == nil || mask == 0 || mask>>inv.legs != 0 {
        return 0
    }
    free := 0
    for i := range inv.berths {
        if atomic.LoadUint64(&inv.berths[i])&mask == 0 {
            free++
        }
    }
    return free
}
```

**Add a benchmark before and after** so the improvement is a number, not a claim:

```go
func BenchmarkBookParallel(b *testing.B) { /* b.RunParallel, report allocs/op */ }
```
Run with `-benchmem`. Target **0 allocs/op** on the booking path.

---

## 4. 🔴 P0 — security holes

### 4.1 `/tokens/issue` has no authentication

`api.go:286` — anyone can mint a booking token with any `subject` and any `entitlement`. **The entire identity layer is bypassable by calling one endpoint.** Since identity-gated fairness is the project's whole thesis, this is the most serious finding in the review.

**Fix:** token issuance moves behind an authenticated admin/identity path — a pre-shared admin key for the prototype, and never on the public listener. It should live on a separate internal port or require an `Authorization` header checked against config.

### 4.2 Privileged endpoints are wide open

`POST /cluster/failover`, `POST /cluster/replicate`, `POST /chart/freeze` are all unauthenticated. Anyone can trigger a leader change, kick off a full directory copy, or freeze a chart.

**Fix:** an `adminOnly` middleware wrapping every mutating operational endpoint.

### 4.3 No request body limits

`decodeJSON` (`api.go:471`) reads an unbounded body. `/queue/assign` accepts an arbitrarily long `IDs` array; `/draw/commit` an arbitrary `Applicants` array; both then allocate proportionally.

**Fix:**

```go
func decodeJSON(r *http.Request, dst any) error {
    defer r.Body.Close()
    limited := http.MaxBytesReader(nil, r.Body, 1<<20) // 1 MiB
    dec := json.NewDecoder(limited)
    dec.DisallowUnknownFields()
    if err := dec.Decode(dst); err != nil {
        return fmt.Errorf("api: decode request: %w", err)
    }
    return nil
}
```

Also cap array lengths explicitly in each handler (e.g. 10,000 IDs) and return `400` beyond it.

### 4.4 No HTTP server timeouts

`cmd/tatkal/main.go:75` uses `http.ListenAndServe` with default (unlimited) timeouts. Slowloris exhausts the connection table with negligible effort.

```go
srv := &http.Server{
    Addr:              *addr,
    Handler:           app.Handler(),
    ReadHeaderTimeout: 5 * time.Second,
    ReadTimeout:       10 * time.Second,
    WriteTimeout:      15 * time.Second,
    IdleTimeout:       60 * time.Second,
    MaxHeaderBytes:    1 << 16,
}
```

Add graceful shutdown on `SIGTERM` — **ECS sends SIGTERM before stopping a task**, and without it in-flight bookings are cut off mid-settlement.

---

## 5. 🔴 P0 — correctness bugs

### 5.1 Empty idempotency key poisons every keyless request

`revamp.go:81` uses `req.IdempotencyKey` as a map key with no validation. Every request that omits it collides on `""`. The first such request creates the record; **every subsequent keyless request returns the first one's result and never books.** One request with an empty key permanently poisons that path.

**Fix:** reject empty or over-long keys at the API boundary with `400`, before reaching the service.

### 5.2 Idempotency record is created before the token is verified

`LoadOrStore` at line 81 happens *before* `VerifyAndConsume` at line 90. An unauthenticated attacker can pre-register arbitrary idempotency keys — unbounded memory growth (§3.1) plus denial of service against any key a legitimate client later uses.

**Fix:** validate the request and verify the token *first*, then `LoadOrStore`.

### 5.3 A concurrent duplicate returns an empty ticket with no error

If a retry arrives while the first request is still in flight, `actual.(*bookingRecord).snapshot()` returns the **zero `Ticket` and a nil error** — the caller gets `202` with a PNR-less ticket and no indication anything is wrong.

**Fix:** return an explicit in-progress signal, or wait briefly on `record.done` with a short context deadline. `Wait()` already exists (`revamp.go:148`) and is unused — wire it in.

### 5.4 `parseDate` returns UTC for Indian journey dates

`api.go:463` — `time.Parse` with no location yields UTC. `2026-08-24` becomes `2026-08-24T00:00:00Z`, which is `05:30 IST`. Shard keys stay internally consistent, but any comparison against wall-clock time (chart freeze, Tatkal window opening, ARP checks) is wrong by 5½ hours.

**Fix:** parse in `Asia/Kolkata` explicitly and store the date as a plain `YYYY-MM-DD` shard key rather than a `time.Time`.

### 5.5 `Release` can clear another booking's bits

`alloc.go:164` guards with `occ&mask != mask`, which only checks the bits are *set* — not that they belong to the caller's booking. Berth with booking A on legs 0–1 and booking B on legs 2–3 has `occ = 1111`; `Release(berth, 0110)` passes the guard and corrupts both.

Callers currently pass the ticket's own mask, so this is not live — but the doc comment claims the operation is "safe and exact", which it is not in general.

**Fix:** correct the comment to state the precondition explicitly, and consider having `Release` take the booking's `(berth, mask)` from an authoritative record only.

---

## 6. ~~The blocker for AWS~~ — RESOLVED by DynamoDB conditional writes

> **⚠️ SUPERSEDED — read `docs/07-storage-architecture.md` first.**
>
> This section described a real blocker: CAS is per-address-space, so two ECS tasks double-book. The fix chosen is **DynamoDB conditional writes as the commit primitive** — the same compare-and-swap, evaluated globally.
>
> **Therefore: no startup guard, no shard router, no ownership leases. Delete `internal/cluster` instead.** Task 1 in §10 is cancelled.
>
> The analysis below is retained because it explains *why* the storage decision was made.

### Original analysis — the invariant does not hold across processes

**This is the most important architectural finding.**

`internal/cluster` simulates a cluster **inside one process**: `cluster.New` builds three nodes, each with its own full `InventoryRegistry`, in the same memory space. `Failover` flips a string. `ReplicateAll` copies a directory under a write lock.

Now deploy that to ECS with two tasks:

```
   ECS task 1              ECS task 2
   ├── registry            ├── registry
   │   └── train 12951     │   └── train 12951     ← SAME train
   │       berth 25 free   │       berth 25 free   ← BOTH think it is free
   └── cluster D,B,C       └── cluster D,B,C

   ALB round-robins two requests → both get berth 25 → DOUBLE BOOKING
```

**`CompareAndSwapUint64` guarantees mutual exclusion within one address space. It guarantees nothing across two.** The zero-oversell claim — claim 1, the centrepiece — is false the moment a second task starts.

Also note `main.go` builds `registry` *and* a `clusterRuntime` containing three more full registries. Four copies of all inventory per process, and the cluster's registries are never used for booking — only for status display. Misleading, and wasteful.

### What has to happen

Shard ownership must become real, meaning **exactly one process owns a given `(train, date, class)` at a time**. Options in increasing order of effort:

| Option | How | Verdict |
|---|---|---|
| **A. Single writer task** | One ECS task for all allocation; scale reads separately | ✅ **Do this first.** Honest, correct, and one process handles 50k/s of the allocation path comfortably — it is a CAS on an in-memory word |
| **B. Shard-routed writers** | A router maps `hash(train,date) → task`; ALB cannot do this, so use an internal gRPC/HTTP router with a shard map | ✅ The real answer. P1 |
| **C. Lease-based ownership** | Each task acquires a lease per shard from Postgres (`SELECT … FOR UPDATE` + heartbeat) and refuses requests for shards it does not hold | ✅ Correct with B, and gives safe failover |
| **D. Redis lock per berth** | — | 🔴 **Never.** Reintroduces a network round-trip and a distributed lock into the hot path, which is precisely what this design exists to avoid |

**Immediate action:** make it *impossible* to run unsafely. Add a startup guard — if `TATKAL_ROLE=allocator` is not set, or if more than one allocator is detected, refuse to start rather than silently double-book. Document loudly in `AGENTS.md` that **allocator tasks run at desired-count 1 until option B lands.**

Rewrite `internal/cluster` as either a genuine multi-process design or an explicitly-labelled in-process *simulation for the demo*. What it must not be is something that looks like a cluster and silently corrupts inventory on ECS.

---

## 7. ~~Postgres~~ — DROPPED

> **⚠️ SUPERSEDED by `docs/07-storage-architecture.md` §7.**
>
> **Partly reinstated.** Booking-path data (idempotency, ledger, config) moves to DynamoDB, whose native TTL fixes §3.1 without a reaper. **But Postgres stays for user management** — accounts, passengers, booking history, consent and DPDP audit. That is a relational workload with a legal deadline attached.
>
> The rule is a boundary, not a ban: **Postgres is never reachable from the booking commit path.**
>
> Original reasoning retained below.

### Original analysis

**Yes, Postgres is the right call**, and nothing in the code uses it yet — which is good, because it is easy to put it in the wrong place.

**Postgres owns (control plane only):**
- Train profiles, stop lists, quota tables, fare config
- **Idempotency records** with TTL — fixes §3.1 and survives task restart
- The reconciliation ledger (currently `internal/ledger`, in memory and also unbounded)
- Issued-token registry, entitlement counters, audit log
- Shard ownership leases (§6, option C)

**Postgres must never:**
- Sit in the berth-allocation path
- Be awaited before returning a booking decision
- Hold berth occupancy as the source of truth

**Write path:** WAL append (local, fast) → async batch flush to Postgres. Allocation never waits on a relational transaction. Use `pgx/v5` with a connection pool sized ~2–4× cores, and hard statement timeouts so a slow query can never stall a settler.

---

## 8. ~~Redis~~ — DROPPED ENTIRELY

> **⚠️ SUPERSEDED by `docs/07-storage-architecture.md` §7.**
>
> **Partly reinstated.** Availability cache and booking rate limits are in-process; idempotency is a DynamoDB item with TTL. **But Redis stays for the account plane** — Aadhaar OTP challenges, session revocation (a signed token cannot be un-signed), and login throttling that must be shared across nodes.
>
> The answer to *"what if Redis goes down"* is not removing it — it is that **Redis is unreachable from the booking path**, so losing it stops new logins and not a single booking.
>
> Original reasoning retained — the *rule* it states still governs any cache we add later.

### Original analysis

> *"if redis goes down everything will be in chaos"*

**Correct, and that is a design smell, not an operational risk to accept.** The fix is not better Redis availability — it is to make sure nothing important *depends* on Redis at all.

### The rule

> **Redis may only hold data whose loss costs performance, never correctness.**
> Every read must have a working fall-through path. If flushing Redis entirely would break a booking, that data is in the wrong place.

### Where each piece of state actually belongs

| State | Naive choice | **Put it here instead** | If Redis dies |
|---|---|---|---|
| Berth occupancy | Redis | **Shard memory + WAL** | Unaffected |
| Queue position | Redis sorted set | **Signed token claim** | Unaffected |
| Session / entitlement | Redis | **Signed token claim** (already is) | Unaffected |
| Idempotency records | Redis | **Postgres** (with Redis as read cache) | Slower |
| Availability cache | Redis | **Redis** ✅ — plus in-process LRU | Falls through to projection |
| Rate limiting | Redis counters | **Local token bucket per task**, Redis advisory only | Per-task limits still enforced |

### The key move: queue position is a signed token, not shared state

This is what removes Redis from the critical path entirely.

```go
// The admission service assigns a randomised position and SIGNS it.
// No shared store. Any task can verify it. Redis is not involved.
type QueueClaim struct {
    Subject  string    `json:"sub"`
    Shard    string    `json:"shard"`
    Position uint32    `json:"pos"`   // randomised, not arrival-ordered
    Window   string    `json:"win"`
    Expires  time.Time `json:"exp"`
}
```

`internal/token` already does exactly this shape of thing — extend it. **Stateless beats shared state: it cannot go down, cannot be flushed, and needs no failover.**

### Rate limiting must fail safe, not fail open or closed

`api.allowFeedRequest` (`api.go:523`) is currently a global mutex over an unevicted map — a hard serialisation point at 50k/s and a slow memory leak. It is also a **fixed window**, so a client gets 2× the limit across a boundary.

Replace with a per-instance token bucket, sharded by key hash across N mutexes (or `sync.Map` of atomic buckets) with periodic eviction. If a shared Redis limiter is added later, treat it as advisory: on Redis error, **fall back to the local bucket** — never fail open, never fail closed.

### Make degradation testable

Add a `REDIS_DISABLED=1` mode and run the full JMeter suite against it. **If any test fails with Redis off, Redis is load-bearing and the design is wrong.** That test is the proof for your question, and it belongs in CI.

---

## 9. AWS and local testing

Nothing exists yet: no `Dockerfile`, no compose file, no Terraform, no JMeter plans, no Makefile.

Assuming **LocalStack** for local AWS emulation, the shape should be:

```
  docker-compose.yml     localstack + postgres + redis + the app
  Dockerfile             multi-stage, distroless/static, one image
  deploy/                ECS task definitions, ALB config, Terraform
  jmeter/                T1–T8 plans
  Makefile               make up · make test · make load · make bench
```

**One image, role selected by env var** — `TATKAL_ROLE=api|allocator|settler|feed`. That matches `PLAN.md` §7.1 and keeps the guard in §6 enforceable.

Health checks need care: `/healthz` currently always returns `ok:true`. It should report **shard ownership and WAL writability**, or ECS will happily route traffic to a task that owns nothing.

---

## 10. Task list — work top-down

### P0 — correctness and safety
1. ~~Startup guard preventing multiple allocator tasks~~ — **CANCELLED.** Conditional writes make multiple allocators safe (§6). Instead: **delete `internal/cluster`**
2. Auth on `/tokens/issue`, `/cluster/*`, `/chart/freeze` (§4.1, §4.2)
3. Reject empty/over-long idempotency keys at the API boundary (§5.1)
4. Verify token *before* `LoadOrStore` (§5.2)
5. Request body limits + array length caps (§4.3)
6. HTTP server timeouts + graceful SIGTERM shutdown (§4.4)

### P0 — scale
7. TTL reaper for `records`, `waitlists`, `feedLimiter` (§3.1)
8. Bounded settlement worker pool with backpressure → `503 Retry-After` (§3.2)
9. Allocation-free `BookWithStrategy` with bounded passes and randomised start (§3.3)
10. Allocation-free `Available()` (§3.3)
11. `BenchmarkBookParallel` with `-benchmem`, target **0 allocs/op** (§3.3)

### P0 — scope
12. Remove legacy service, mode flag, and API branch (§2)
13. Add `OrderPolicy` strategy flag so the comparison survives (§2)

### P1
14. In-progress response for concurrent duplicates (§5.3)
15. IST-correct date handling (§5.4)
16. `internal/store` interface + DynamoDB and in-memory implementations; replace `internal/wal`
17. Idempotency as DynamoDB items with TTL — supersedes the §3.1 reaper
17b. `internal/accounts` — Postgres user management, kept out of the booking path
17c. Redis for OTP, session revocation and login throttle; booking path must not import it
18. Dockerfile, docker-compose with LocalStack (DynamoDB + S3), Makefile (§9)
19. `/healthz` reporting real shard ownership and WAL writability (§9)
20. Best-fit scoring by **leg adjacency**, not total occupancy — claim 4's quality depends on it

### P2
21. S3 snapshot + Streams replay for cold-start warming
22. JMeter T1–T8
23. ECS task definitions and Terraform

---

## 11. What not to change

Do not "fix" these — they are correct and deliberate:

- The 64-bit leg bitmap and CAS commit
- `CheckInvariants` recomputing from occupancy rather than trusting counters
- Zero external dependencies in `internal/alloc`
- The WAL-plus-snapshot durability model
- `Mask`'s 64-leg special case (`alloc.go:73`) — that branch is genuinely needed
- Per-shard single-writer ownership as the concurrency model

The fixes above are about **bounding** the system — memory, goroutines, request sizes, ownership. The allocation idea itself is sound and should not be touched.
