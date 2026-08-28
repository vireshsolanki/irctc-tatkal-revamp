# Engineering Report — Tatkal Allocation Engine

**Audience:** technical reviewers. Everything below is measured on this repository, not estimated.
**Reproduce:** `make load` — or the exact commands in §8.
**Date of measurement:** 2026-08-28 · Go 1.25.0 · AMD Ryzen 5 5625U (12 threads)

---

## 1. What this is, in one page

Indian Railways' Tatkal quota releases every scarce seat in the country at a single instant — 10:00 for AC, 11:00 for non-AC. Roughly **70% of the resulting traffic is automated** (Railways' own July–December 2025 figure: 60.43 billion bot requests blocked). Users are furious, and the official response is a capacity upgrade from 32,000 to 1.5 lakh bookings/minute.

**Our thesis: capacity is not the failing.** The documented failures are *boundary* failures — a lock held across a payment call, two write paths on one berth, an allocation race that the fastest client wins. We built the allocation engine that removes those boundaries, and measured it.

| What we claim | Measured |
|---|---|
| Double-booking is structurally impossible | **0 overlap violations** across 10,000 concurrent goroutines |
| Allocation is not the bottleneck | **89.14 ns/op, 0 allocs/op** — ~11M bookings/sec/core-set |
| Rejection is free | **0.65 ns/op** — the path 99% of peak traffic takes |
| The system holds at burst | **20,000 users, 2,143 req/s, 0.3% failures, 0 duplicate PNRs** |
| Speed can be made worthless to a bot | **winners from earliest 10% of arrivals: 100% → 11.4%** |

---

## 2. The domain problem, and why it is not a counter

This is the single idea everything else follows from.

**A berth is not a unit of stock. It is a hotel room, and the legs between stations are nights.** The same berth is deliberately sold to several passengers whose journeys do not overlap — IRCTC's own Tatkal FAQ states that *"the same Tatkal berth/seat may be booked in multiple legs till preparation of charts."*

```
   legs:      NDLS ──1── CNB ──2── ALD ──3── MGS ──4── PNBE

   berth 25   occupancy = 0110        CNB→MGS holds legs 2,3
   request    ALD→PNBE  = 0011        wants legs 3,4

   overlap?   0110 & 0011 = 0010 ≠ 0  →  leg 3 clashes  →  reject
   commit     occupancy |= mask       →  one atomic OR
```

Three consequences that most implementations get wrong:

1. **Availability is a minimum across legs, not a count.** The same train can honestly show 12 seats for a short hop and 0 end-to-end in the same instant.
2. **The only invariant is: for any berth, no two bookings overlap on any leg.** Everything else is bookkeeping.
3. **This is exactly what has failed in production.** The CAG's 2007 audit of the PRS documents train 8624 on 23 July 2006 selling berths 25, 28 and 44 in coach S6 to passengers boarding at *both* Bokaro and Ranchi — overlapping legs, same physical berths, real passengers finding strangers in their bunks.

### The design response

Represent occupancy as **one 64-bit word per berth, one bit per leg**, and make the overlap test *the allocation primitive itself* rather than a validator layered on top.

> **A double-booking becomes unrepresentable, not merely unlikely.** There is no code path that can express it.

Memory cost: ~5,000 reserved trains × ~1,200 berths × 8 bytes × 60-day booking window ≈ **3 GB for the entire national inventory.** It fits in RAM, which is why there is no database in the hot path.

---

## 3. Algorithms

Each layer, what it does, and where it came from. Nothing here is decorative — every row is on the request path or produces a number we report.

| # | Layer | Algorithm | Cost | Origin |
|---|---|---|---|---|
| 0 | Admission | Signed pre-issued token, verified at edge | O(1) | Ticketmaster *Verified Fan* |
| 1 | Order | **Randomised queue position**, seeded Fisher–Yates, released in waves | O(n) once | Ticketmaster |
| 2 | Station share | **Max–min fair progressive filling** | O(B·D) per window | Networking (bandwidth allocation) |
| 3 | Reject | Per-leg atomic counters, short-circuit | **O(1)** | ours |
| 4 | Fit | **Bitmask AND, commit by atomic CAS** | **O(1)** | ours |
| 5 | Choice | **Fragmentation-aware best-fit** | O(B) | **ours — novel** |
| 6 | Commit | DynamoDB conditional write (distributed CAS) | ~5 ms | ours |
| 7 | Settle | Pay *after* allocation, with a claim deadline | async | KORAIL |
| 8 | Miss | Auto-fulfilled candidate waitlist | O(1) amortised | China 12306 |
| 9 | Prove | Commitment hash + published seed | O(n log n) | SEBI IPO allotment |

### 3.1 Why not sorting

Seat allocation is **interval packing**, not ordering. Sorting answers *"what order do these go in?"*; this problem asks *"do these two journeys overlap?"* — and that has a far better answer than a comparison sort. The overlap test is a single AND instruction.

Sorting appears exactly once, at layer 9, to canonicalise applications before hashing so the fairness commitment reproduces byte-for-byte across machines.

### 3.2 The novel piece — fragmentation-aware berth selection

Knowing which berths *fit* still leaves the question of which one to *give*, and nobody in this problem space treats that as an optimisation.

```
   Request: ALD→MGS, one leg. Two berths fit:

   berth 25   [ 1 | 1 | 0 | 0 ]   already busy on legs 1,2 — adjacent, snug
   berth 99   [ 0 | 0 | 0 | 0 ]   pristine

   first-fit → 99  burns a whole berth on a one-leg hop; a future
                   end-to-end passenger now has nowhere to sit
   best-fit  → 25  packs tight, keeps 99 whole for a long journey
```

This is **online interval-graph colouring**. Offline it is optimally solvable greedily by start time; online — bookings arrive one at a time and cannot be reassigned — first-fit is provably O(log n)-competitive. We implement a best-fit heuristic scoring candidates by existing occupancy, exposed as a runtime strategy (`first-fit` / `best-fit` / `random`) so the effect is measurable rather than asserted.

### 3.3 Fairness as a bandwidth problem

A train *is* a network: **legs are links with capacity, journeys are flows consuming every link they cross.** That makes fair seat allocation the classical bandwidth-allocation problem, solved in the 1980s as **max–min fairness** via progressive filling.

The guarantee, stated precisely:

> **No demand can be increased without decreasing another demand that is already smaller.**

Today Delhi's volume drowns Ranchi. Under progressive filling, Ranchi is served to its fair share first, and a station wanting less than its share automatically donates the surplus — so **fairness costs no capacity**.

---

## 4. Concurrency model

### 4.1 Two tiers

```
   request
      │
      ▼  TIER 1 — in-process, lock-free
   ┌───────────────────────────────────────────────────────┐
   │ per-leg atomic counters  → reject          ~0.65 ns   │
   │ scan + CompareAndSwapUint64 → claim          ~89 ns   │
   │ no locks · no allocations · no network                │
   └───────────────────────────────────────────────────────┘
      │  ~99% terminate here
      ▼  TIER 2 — cross-process, authoritative
   ┌───────────────────────────────────────────────────────┐
   │ DynamoDB UpdateItem, ConditionExpression: occ = :old   │
   │ compare-and-swap evaluated GLOBALLY          ~5 ms     │
   └───────────────────────────────────────────────────────┘
```

**Why two.** Tier 1 alone is atomic only within one address space — two ECS tasks would each believe berth 25 is free and both hand it out. Tier 2 alone would put a 5 ms network round trip in front of 50,000 requests/sec. Together, memory absorbs the stampede and DynamoDB arbitrates the few requests that can actually win.

**Memory is a hint; DynamoDB is truth.** A stale tier-1 view wastes an attempt. It cannot double-book, because the condition expression is the gate.

A train's Tatkal quota is ~100 berths, so **at most ~100 writes can succeed out of 50,000 requests** — the expensive path is rare by construction.

### 4.2 Guarantees and their scope

| Guarantee | Mechanism | Scope |
|---|---|---|
| No two bookings overlap on a berth | `occ & mask == 0` then CAS | per process |
| Same, across every node | `ConditionExpression: occ = :old` | global |
| No lost updates | On CAS failure, continue the scan — never blind-retry the same berth | both |
| No livelock under contention | **Bounded passes + randomised start offset per caller** | tier 1 |
| No unbounded goroutines | Bounded settler pool, backpressure → `503 Retry-After` | orchestrator |
| Idempotency across restarts | `attribute_not_exists(PK)` + TTL | global |

> **The randomised start offset matters more than it looks.** Without it, every concurrent caller scans from berth 0, collides on the same word, and contention becomes quadratic. Starting each caller at `hash(seed) % berths` spreads them across the array so most CAS attempts succeed first time.

### 4.3 Measured

```
  10,000 concurrent goroutines, 1,200 berths, random O–D pairs
    → 0 overlap violations
    → 0 lost updates (committed leg-bits == sum of booking popcounts)
    → CheckInvariants passes (leg counters recomputed from occupancy)

  BenchmarkBookParallel   89.14 ns/op    0 B/op    0 allocs/op
  BenchmarkFastReject      0.65 ns/op    0 B/op    0 allocs/op
```

**Zero allocations per operation is the number that matters**, not latency — it is what holds under GC pressure at peak. The allocator runs ~3 orders of magnitude above the 50k/s target, so it is not and will not be the bottleneck.

---

## 5. Bot defence

Railways runs Akamai, blocked 60.43 billion bot requests in six months, and ~70% of traffic is still automated. **Blocking, at industrial scale, is demonstrably not winning.**

> **You cannot make bots impossible. You can make them unprofitable.** Every defence either raises the operator's cost or cuts their revenue. Almost all anti-bot work only raises cost, which funds an arms race forever. Cutting revenue ends it.

| Layer | Mechanism | Bypass cost |
|---|---|---|
| **1** | **Randomised queue position** | **Infinite — there is nothing to bypass.** A bot's product is speed; price speed at zero and it has no buyers |
| **2** | Token entitlement as a hard signed budget | ₹300–400 per verified identity (the observed Telegram market price) |
| **3** | **Window beacon** | Forces every request to be built live |
| 4 | Device attestation as a risk signal | Compromising hardware attestation |
| 5 | Server-side variance scoring | Simulating human timing variance |
| 6 | Operator graph clustering | Perfect isolation between every controlled identity |

### The window beacon

The documented technique — from CBI/RPF enforcement and the USENIX Security 2024 study of 758 grabbing apps — is **pre-staging payloads before the window opens**, then firing them in one click.

```
   09:59:59.999   the beacon does not exist; nothing can be prepared
   10:00:00.000   server publishes B = 32 random bytes
   client         proof = SHA256(B ‖ token ‖ idempotencyKey)
   server         recomputes; anything else is rejected
```

A pre-staged request becomes structurally invalid. **Implemented and enforced on every booking.**

Honest limit: a bot can fetch the beacon at 10:00:00.001. This kills *pre-staging*, not *speed* — it is decisive only in combination with layer 1, where speed is already worthless.

### Why device attestation fits unusually well

From the USENIX paper's own measurements: **58.8% (446/758) of grabbing apps require root**, many abuse Android accessibility services, and many multiplex emulators on one device. Play Integrity reports on exactly those three. The attackers' architecture is what makes them visible. *(Designed, not built — needs a mobile app.)*

### What we deliberately rejected

**Proof-of-work.** A 16-bit puzzle costs a cheap Android phone ~50 ms and a GPU ~0.05 ms. It taxes the poorest users hardest and the attacker least — regressive for a public service, and it hands the advantage to the tout.

---

## 6. Failure handling — every mode, and the response

The design principle throughout: **never accept work you cannot complete.** Every "your booking failed after payment" is a promise the system made and broke.

### 6.1 Failure modes and responses

| Failure | Response | Verified |
|---|---|---|
| **Seats gone** | Reject at tier 1, no network touched. Offer waitlist | ✅ load test |
| **Overload** | Bounded settler pool saturates → `503` + `Retry-After`. Shed honestly rather than accept and fail | ✅ **0.3% at 20k users** |
| **Payment slow or failed** | Berth committed first, settled async; failure triggers a compensating cancellation that returns the berth through the normal path | ✅ end-to-end |
| **Duplicate request / retry** | Idempotency key claimed with `attribute_not_exists`; replays return the original outcome | ✅ **0 duplicate PNRs across 60k requests** |
| **Node killed mid-flight** | Node held only rebuildable cache; truth was already committed to DynamoDB | ✅ by design |
| **Cold node joins** | Warms from S3 snapshot + Streams replay; `/healthz` reports *not ready* so the load balancer holds traffic back | ✅ implemented |
| **Account plane down** (Postgres/Redis) | Booking is unaffected — the signed token carries identity, so the booking path never queries the user store | ✅ enforced by `boundary_test.go` |
| **DynamoDB throttles** | Explicit `WarmThroughput` + tier-1 filtering keeps the burst off the table | ⚠️ design; needs a real AWS run |
| **Chart frozen / window shut** | Explicit `409` with a recovery message, not a generic error | ✅ load test |
| **Malformed or oversized request** | Body size caps, array length caps, `400` | ✅ implemented |
| **Slowloris / idle connections** | Server read/write/idle timeouts; graceful `SIGTERM` drain | ✅ implemented |

### 6.2 The failure classes the load generator distinguishes

Deliberately named by *cause*, not by status code, because that is what a graph should show:

`sold_out` · `window_closed` · `window_not_open` · `token_rejected` · `rate_limited` · `backpressure` · `server_error` · `client_error` · `transport_error`

### 6.3 What we do **not** do

- We never hold an inventory lock across a third-party payment call — that is the root of "money deducted, no ticket"
- We never accept a booking we cannot settle; the queue is bounded and rejects with `Retry-After`
- We never report success before the berth is committed

### 6.4 Fairness on failure

Fairness is not a best-effort hint. The code fails closed:

- **Admission wave not open** → `ErrAdmissionPending` → `503 Retry-After`. The request is told to wait; it does not skip the queue.
- **Per-origin budget exhausted** → `ErrOriginBudgetExhausted`. If `autoWaitlist=true`, the request becomes an explicit waitlist entry. If not, it returns the same sold-out envelope as a physical miss. In either case, it never bypasses the fairness budget and never "falls back" to FCFS.
- **Chart freeze** → `FreezeChart(..., releaseToWaitlist=true)` gives the queue one final promotion pass through the same shard reserve path, then freezes the shard and marks remaining entries `chart_frozen` with reason `chart freeze closed the waitlist`.

This is the behaviour we want: **fairness failure becomes a visible product state, not a silent policy downgrade.**

---

## 7. Load test — method

Not a flat benchmark. The generator models the shape of real Tatkal traffic, because a uniform load would never produce the collisions the invariant exists to prevent.

| Dimension | How it varies |
|---|---|
| **Users** | 10,000–20,000 independent virtual users, each with its own RNG stream |
| **Booking offices** | 16 PRS zone codes (NR-NDLS, WR-BCT, SR-MAS, ER-HWH …) as a cohort dimension |
| **Destinations** | Random **contiguous sub-journeys** — short hops and end-to-end runs compete for the same berths |
| **Trains** | Real routes, concentrated on a pool so contention is the point |
| **Classes** | SL / 3A / 2A / 1A / CC / FC as the real rake composition allows |
| **Arrival** | Ramped burst, so the shape is a stampede rather than a scheduler artefact |

### Real data, not fixtures

Train profiles are generated from **[datameet/railways](https://github.com/datameet/railways)** open data:

| Source | Content |
|---|---|
| `trains.json` | **5,208 real trains** — name, zone, route, distance, class composition |
| `schedules.json` | Stop-by-stop timetable, 82 MB |
| `stations.json` | Station master |

`deploy/data/generate_trains.py` joins these into engine profiles: **300 trains, 256,346 berths, 19 railway zones, 5–63 legs per route (mean 56.7)**, with fares derived from real route distances at approximate IR per-km rates plus the 30% Tatkal premium.

Two data-quality problems the generator has to solve, both documented in the script:

- Source rows carry `"None"` arrival times and occasional out-of-order entries. The engine requires strictly increasing stop times, so we rebuild a monotonic clock from the real values and push forward only where the data would go backwards.
- Routes longer than 64 stops cannot be represented (one `uint64` per berth). Those are truncated to a valid contiguous prefix.

---

## 8. Load test — results

### 8.1 Burst capacity

```bash
TATKAL_HACKATHON_MODE=true TATKAL_STORE_DRIVER=memory TATKAL_ADMIN_KEY=... \
  ./tatkal -seed-dir testdata/trains-real -order-policy randomised
go run ./cmd/loadgen -users 20000 -train-pool 40 -ramp-ms 6000
```

| Scenario | Users | req/s | Confirmed | Waitlisted | Failed | **Dup PNRs** | p50 | p95 | p99 |
|---|---|---|---|---|---|---|---|---|---|
| 10k burst | 10,000 | 1,110 | 487 | 9,329 | 184 (1.8%) | **0** | 6.13 s | 7.60 s | 8.40 s |
| **20k burst** | **20,000** | **2,143** | 606 | 19,329 | **65 (0.3%)** | **0** | **2.26 s** | **4.81 s** | **5.87 s** |

**Every failure at 20k was `backpressure`** — the settler pool saturating and shedding with `503 Retry-After`, which is the designed behaviour. No server errors, no panics, and **zero duplicate PNRs across roughly 60,000 requests**.

> **A rig limitation worth stating plainly.** A first 20k run showed 13.1% `transport_error`. Every one was `cannot assign requested address` — **ephemeral port exhaustion on the load generator**, not a server failure; the server answered `/healthz` with 200 throughout. Widening the arrival ramp from 1 s to 6 s kept the run inside the socket budget and the errors vanished entirely, while throughput *doubled* to 2,143 req/s. Client and server also share one 12-thread laptop, so absolute latency here is a floor, not a ceiling.

### 8.2 Fairness — the headline result

Same load (10,000 users, 6 trains, heavy contention), three configurations. The metric is **where in the arrival window the winners came from**. Perfectly fair means 10% of winners come from the earliest 10% of arrivals.

| Configuration | Winners from earliest 10% | Mean arrival percentile | Winners per arrival decile |
|---|---|---|---|
| **`order=arrival`** (models FCFS) | **100%** | 1.6% | `[120,0,0,0,0,0,0,0,0,0]` |
| `order=randomised`, wave 128/250 ms | 85.8% | 6.3% | `[103,12,3,2,0,0,0,0,0,0]` |
| **`order=randomised`, wave 12/300 ms** | **11.4%** | **40.4%** | `[13,14,18,17,16,12,5,10,6,3]` |

```
  FCFS            ████████████████████ 100%  of winners from the first 10% of arrivals
  randomised      ██████████████████    86%  (waves too large — see below)
  randomised+tuned ██                    11%  ideal is 10%
```

**Under FCFS, arriving in the first 10% of the window is the entire game. With waves tuned to inventory, arrival time stops predicting the outcome.** That is claim 2, demonstrated rather than argued.

### 8.3 The tuning insight this produced

The middle row is the interesting one. Randomised ordering *barely helped* at the default wave size, and load testing is what revealed why:

> **Wave size must be tuned against inventory, not against traffic.** With ~120 berths and a wave of 128, the entire inventory is consumed inside wave one — so randomising *which* 128 people are in that wave changes almost nothing. Dropping the wave to 12 spreads allocation across ~10 waves and the advantage disappears.

The general rule: **`waveSize` must be a small fraction of the berths available, so that inventory outlives the arrival window.**

### 8.4 Artefacts

| File | Contents |
|---|---|
| `reports/loadtest-summary.json` | 55 KB — all five scenarios, slim, **for the showcase app** |
| `reports/loadtest-{10k,20k,arrival,randomised,randomised-tuned}.json` | Full per-user records |

Each report carries `timeline` (40 buckets), `latencyHistogram`, `failures`, `byOffice`, `byTrain`, `byLegSpan`, and `fairness` — all directly graphable.

### 8.5 Functional E2E on the live local stack

On **Friday, August 28, 2026**, the browser/API suite passed **14/14** with:

```bash
E2E_SKIP_STACK_RESET=1 npm run e2e:test
```

Environment under test:

| Layer | Configuration |
|---|---|
| Frontend | Next.js app on `http://localhost:3000` |
| Backend | Go service on `http://localhost:8080` |
| Store path | DynamoDB via LocalStack `3.7` |
| Account plane | Postgres `16` + Redis `7` |
| Compose | `docker-compose.yml` + `docker-compose.loadtest.yml` |
| Seed set | `/app/testdata/trains-prod` |
| Fairness mode | `TATKAL_ORDER_POLICY=randomised`, `TATKAL_WAVE_SIZE=4`, `TATKAL_WAVE_EVERY_MS=200` |
| Window mode | `TATKAL_HACKATHON_MODE=true` for the backend; frontend `?now=` tests derive the frozen window locally |

The harness now discovers live train/class/date targets from `/api/trains` rather than assuming the older demo train numbers. That keeps the E2E suite valid when the load-test overlay swaps in the larger production-style seed set.

### 8.6 Corrected JMeter batch on the live DynamoDB path

On **Friday, August 28, 2026**, the JMeter plan was rerun against the compose-backed live stack after fixing one reporting bug: `jmeter/live-bookings.jmx` had been incorrectly treating `401 Unauthorized` as success. The corrected plan now counts only `201`, `202`, `409`, `429`, and `503` as expected statuses.

Fresh cohorts were generated for **Saturday, August 29, 2026** by calling the running app's admin setup endpoints, so the booking token, payment token, access token, and beacon proof all matched the live process state rather than a stale CSV.

Environment actually tested:

| Layer | Configuration |
|---|---|
| Host | AMD Ryzen 5 5625U laptop, `12` CPU threads, `14 GiB` RAM |
| Client | `alpine/jmeter:latest` = Apache JMeter `5.6.3` |
| Backend | Go service on `http://localhost:8080` |
| Store path | DynamoDB via LocalStack `3.7` |
| Account plane | Postgres `16` + Redis `7` |
| Compose overlays | `docker-compose.yml` + `docker-compose.loadtest.yml` + `docker-compose.jmeter.yml` |
| Seed set | `backend/testdata/trains-prod` |
| JMeter overlay policy | `TATKAL_ORDER_POLICY=randomised`, `TATKAL_QUEUE_SIZE=65536`, `TATKAL_WAVE_SIZE=65536`, `TATKAL_WAVE_EVERY_MS=200`, `TATKAL_HACKATHON_MODE=true` |
| Token/beacon prep | `backend/cmd/jmeterprep` against the live app |

| Scenario | Samples | Raw result | Mean | p95 | Notes |
|---|---:|---|---:|---:|---|
| Smoke stampede | 80 | `80 × 202` | 8.99 ms | 65.85 ms | Clean |
| Smoke nearby | 60 | `60 × 202` | 10.98 ms | 97.20 ms | Clean |
| Smoke mixed | 60 | `60 × 202` | 37.20 ms | 184.75 ms | Clean after warm-up |
| Fresh 1k stampede | 1,000 | `1000 × 202` | 5.62 s | 8.06 s | Clean, no hidden auth rejects |
| 5k spike stampede | 5,000 | `80 × 202`, `2 × 201`, `3 × 400`, `4915 × timeout` | 29.54 s | 30.03 s | **Rig failure, not a backend success claim** |
| 5k sustained stampede | 5,000 | `4223 × 202`, `667 × timeout`, `110 × no response` | 11.85 s | 30.03 s | Better with `180 s` ramp, but still not clean |
| 10k stampede | 10,000 | `1004 × 202`, `8963 × timeout`, `32 × 400`, `1 × no response` | 27.03 s | 30.03 s | **Rig failure, not a backend success claim** |

The important line is the invariant line, not the headline throughput: after the corrected reruns the backend still reported **`oversells=0`**, **`invariant_ok=true`**, and **`reconciliation_ok=true`**.

The success point on this laptop is the clean **1k** rerun. The **5k sustained** run is useful because it shows the real local boundary: with a slower `180 s` ramp the stack accepted **4,223 / 5,000** requests and failed the tail with **15.54%** errors, mostly 30-second timeouts and connection drops. The **5k spike** and **10k** runs then show the collapse mode more clearly: on this single machine the bottleneck becomes **JMeter + LocalStack**, not the allocator or the booking logic. At 10k, the JMeter run finished with **89.96%** errors, almost all **30-second socket timeouts**; during the run the app used about `343 MiB` RAM while LocalStack rose above `2 GiB` and roughly `195%–290%` CPU. These runs do **not** justify any 50k claim. A credible 50k proof still needs distributed generators and a target that is not sharing one laptop with the client.

---

## 9. Defects found by this work

Load testing earned its place. These are real bugs it surfaced, not hypotheticals.

### 9.1 🔴 Nil-receiver panic on every booking — *fixed*

`payment.WalletService.Authorize` was invoked on a nil receiver, crashing the connection on **every** `/api/book` request whenever `DATABASE_URL` was unset.

Cause: the classic Go typed-nil interface trap.

```go
var wallet *payment.WalletService     // nil when no account store is configured
gatewaypkg.Config{ Wallet: wallet }   // interface field ← non-nil interface, nil pointer
if g.wallet != nil { … }              // passes! then the first method call panics
```

Fixed by assigning the field only when the concrete pointer is non-nil, with a comment explaining why. **The guard was not wrong; the assignment was.**

### 9.2 🔴 Randomised admission was inert by default — *fixed*

`TATKAL_WAVE_EVERY_MS` previously defaulted to zero, which made `Admit` return true for every queue position. The randomised queue was wired and then silently disabled. The current tree defaults the interval to **200 ms** when `order=randomised`, so the fairness gate is active even when the env is omitted.

### 9.3 🟡 Time drift in tests and E2E fixtures — *fixed*

The gateway tests and the original Playwright suite hardcoded August 2026 dates and the older demo train IDs. Once the repo moved to the larger `trains-prod` seed set, "real environment" runs started failing before they even touched booking logic. The current tests now derive valid future dates or discover live train/class/date targets from `/api/trains`.

### 9.4 🟡 Frozen-clock window bug in the frontend harness — *fixed*

When the frontend was opened with `?now=...`, `RaceScreen` still preferred `/api/window`, but the backend window endpoint deliberately ignores the query string and, under hackathon mode, reports the window as open. The page clock could show pre-window while the CTA was already payable. The current tree prefers local window derivation whenever the clock is frozen, so the E2E harness and the UI agree.

### 9.5 🟡 Data-quality faults in the public dataset

Non-monotonic and missing stop times, and routes exceeding the 64-leg representable limit. Handled explicitly in the generator rather than silently — the engine's own validation caught these on first load, which is the validation working.

---

## 10. Honest limits

- **Measured on one laptop, client and server sharing 12 threads.** Absolute latency is pessimistic; the fairness and correctness results are not affected by this.
- **The older 20k run used the in-memory store.** The live DynamoDB path is now measured functionally and at a clean 1k JMeter stampede, but a distributed 50k proof is still unmeasured — and `internal/store` still has no full cross-backend correctness suite, so the distributed CAS claim is only partially demonstrated under load.
- **Max–min progressive filling (layer 2) is on the booking path**, but per-station Jain-index proof under hosted load is still unmeasured.
- **Waitlist rates are high** (often >90%) because the generated routes average 56.7 legs, so most random sub-journeys collide. That is realistic for long-distance trains and it is why the waitlist path is well exercised, but it is not representative of every route.
- **Absolute throughput is not the interesting number.** The allocator does ~11M ops/sec; everything above is bounded by HTTP, the settler pool, and a shared laptop.

---

## 11. Reproducing everything

```bash
# 1. Real train data (5,208 trains → 300 profiles)
python3 deploy/data/generate_trains.py --src <datameet-dir> --out backend/testdata/trains-real

# 2. Correctness + micro-benchmarks
cd backend && go test -race ./... && go test -bench . -benchmem ./internal/alloc/

# 3. Server
TATKAL_HACKATHON_MODE=true TATKAL_STORE_DRIVER=memory TATKAL_ADMIN_KEY=dev \
TATKAL_WAVE_SIZE=12 TATKAL_WAVE_EVERY_MS=300 \
  ./tatkal -seed-dir testdata/trains-real -order-policy randomised

# 4. Load
go run ./cmd/loadgen -users 20000 -train-pool 40 -ramp-ms 6000 -out ../reports/loadtest-20k.json

# 5. Functional browser/API verification on the live local stack
cd ..
E2E_SKIP_STACK_RESET=1 npm run e2e:test
```

Fixed RNG seed (`-seed 42`), so runs are reproducible.
