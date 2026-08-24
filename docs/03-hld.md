# Tatkal Revamp — High Level Design

**Companion to:** `01-research-dossier.md` (evidence), `02-how-it-works.md` (current system)
**Status:** proposal for discussion. Two decisions (§2, §8) are blocking and not ours alone to make.

---

## 1. In one page

**The problem is not scale. It is three bad boundaries.**

1. Inventory locks are held across a third-party payment call.
2. Identity verification happens *during* the stampede instead of before it.
3. Allocation is first-come-first-served, which is a race that bots win by construction.

Fix those three and the capacity problem largely evaporates — because the biggest single lever, moving off FCFS, **reduces peak load by roughly two orders of magnitude** rather than requiring us to serve it (§8.4).

The design therefore has four moving parts:

```
  1. Let people in early      →  pre-issued booking tokens, identity checked before 10:00
  2. Stop racing              →  apply over a window, draw fairly, publish proof
  3. Allocate correctly       →  in-memory leg bitmaps, one writer per train, CAS commit
  4. Pay afterwards           →  commit the berth, settle money async, compensate on failure
```

---

## 2. Scope boundary — **BLOCKING DECISION**

```
   Passenger ──► IRCTC (NGeT)  ─────────────►  CRIS / PRS (CONCERT)
                 e-ticketing                    seat inventory, quotas,
                 payments, identity              PNR, charting, fares
                 ▲                               ▲
                 │                               │
             Layer 1                         Layer 2
      admission, identity,              allocation core, leg bitmaps,
      fairness, payment saga            waitlist, charting
```

IRCTC is a wrapper over PRS and **does not own seat inventory** `[B]`. So:

| If we own | We can build | We cannot touch |
|---|---|---|
| **Layer 1 only** | §5 Admission, §6 Identity, §9 Payment saga, §7 read projections | Quota tables, allocation, waitlist, charting |
| **Layer 1 + 2** | Everything in this document | — |

**Nothing below §7 is buildable without Layer 2 access.** Settle this before any effort is committed.

The good news: §5, §6 and §9 sit entirely in Layer 1, and together they address the largest source of user-visible pain (debited-no-PNR, released berths, OTP failures at peak). **If we only get Layer 1, that is still a worthwhile project** — it just isn't a fairness fix.

---

## 3. Design goals

| Goal | Target |
|---|---|
| **Zero oversell** | Structurally impossible, not merely tested for |
| **Zero debited-without-ticket** | End-to-end idempotency + reconciliation ledger |
| **Fairness** | Speed and parallelism confer no advantage |
| **Peak survivability** | Degrade honestly; never show a spinner then an error |
| **Verifiability** | A user can check they were treated fairly |
| **Migration safety** | Dual-run and reconcile against legacy before cutover |

**Non-goals:** replacing PRS wholesale; revenue optimisation / dynamic pricing; changing quota *sizes* (a Railway Board matter).

---

## 4. The sizing insight that shapes everything

Work out how much state the allocation core actually holds:

```
  reserved trains                    ~5,000
  average reserved berths per train  ~1,200
  ────────────────────────────────────────────
  berths per journey date            ~6,000,000
  × 8 bytes (one 64-bit leg mask)    ~48 MB per date
  × 60 days (current ARP)            ~2.9 GB
```

**The entire national berth inventory, at berth × leg granularity, for the whole booking window, is about 3 GB.** It fits in RAM on a single ordinary machine, with room to spare.

This is the most important number in the document, because it means:

- **No database in the hot path.** The allocation core is an in-memory state machine with a write-ahead log. Durability comes from the log and replication, not from a transactional store.
- **No distributed locks.** Each shard is single-writer; within a shard there is no contention to coordinate.
- **Allocation is not the bottleneck.** A CAS against an in-memory word is nanoseconds. The bottleneck is log durability, solved by group commit.

Every architecture that reaches for Redis locks and Kafka to protect a database is solving a problem we do not need to have.

---

## 5. Architecture

```
                         ┌───────────────────────────────┐
   clients ─────────────►│  EDGE / ADMISSION             │  WAF, TLS, global rate limit,
   (web, app, agents)    │  token validation, fast-reject│  per-identity + per-IP quotas
                         └──────────────┬────────────────┘
                                        │  (only valid tokens pass)
              ┌─────────────────────────┼─────────────────────────┐
              ▼                         ▼                         ▼
   ┌──────────────────┐      ┌────────────────────┐    ┌────────────────────┐
   │ IDENTITY /       │      │ APPLICATION or     │    │ AVAILABILITY       │
   │ PRE-AUTH         │      │ BOOKING ORCH.      │    │ PROJECTION (read)  │
   │                  │      │                    │    │                    │
   │ Aadhaar verify   │      │ lottery: record    │    │ popcount over leg  │
   │ BEFORE window    │      │ application (cheap)│    │ columns; replicas; │
   │ issues signed    │      │ FCFS: drive saga   │    │ stale-by-design    │
   │ booking token    │      └─────────┬──────────┘    └─────────▲──────────┘
   └──────────────────┘                │                         │
                                       ▼                         │ change stream
                         ┌───────────────────────────────────────┴──────────┐
                         │  ALLOCATION CORE                                 │
                         │  sharded by (train_no, journey_date)             │
                         │  single-writer per shard, in-memory leg bitmaps  │
                         │  allocate ⟺ (occupancy & mask)==0, commit = OR   │
                         │  WAL + Raft replication + periodic snapshot      │
                         └───────┬──────────────────────────┬───────────────┘
                                 │                          │
                    ┌────────────▼──────────┐   ┌───────────▼─────────────┐
                    │ PAYMENT & SETTLEMENT  │   │ WAITLIST / RAC / CHART  │
                    │ async saga, idempotent│   │ promotion, freeze,      │
                    │ ledger, compensations │   │ quota release at chart  │
                    └───────────────────────┘   └─────────────────────────┘
                                 │
                    ┌────────────▼──────────────────────────────────────┐
                    │ RECONCILIATION — dual-run vs legacy, ledger match │
                    └───────────────────────────────────────────────────┘
```

---

## 6. Identity and pre-authorisation

**Problem being solved:** Aadhaar OTP currently puts UIDAI and an SMS gateway in the critical path at exactly 10:00:00 `[B]`.

**Design:** move verification *before* the window entirely.

```
   any time before 10:00          at 10:00
   ─────────────────────          ────────
   user verifies Aadhaar   ──►    presents signed token  ──►  admitted
   receives signed
   BOOKING TOKEN
     · subject: verified identity hash
     · valid: window date + class
     · entitlement: N applications
     · short TTL, single-use per application
```

Properties:

- **UIDAI is never called during the stampede.** Verification is spread across the preceding hours or days.
- Tokens are **stateless and verifiable at the edge** — an invalid or spent token is rejected without touching any service behind it.
- The token carries the **entitlement**, which is what makes per-identity limits enforceable rather than advisory.
- Loss of UIDAI availability at 10:00 becomes a non-event.

**Constraint:** Aadhaar handling is governed by the Aadhaar Act — storage prohibitions, consent, audit logging. Store a salted identity hash, never the number. **Get this reviewed by compliance before implementation, not after.**

---

## 7. Availability — the read path

~27:1 enquiry-to-booking ratio in CRIS's own targets `[B]`. Reads and writes must not share an architecture.

- Availability is a **projection**, derived from the allocation core's change stream.
- For an O→D pair it is a **popcount over the leg columns in `[origin, destination)`** — cheap and trivially parallel.
- Served from **read replicas**, aggressively cached, **explicitly stale**.

**Show the staleness.** "Availability as of 10:00:03" is honest and manages expectations. A number presented as live, which is then contradicted at booking, reads as the system lying — and is a large and entirely avoidable share of user anger.

---

## 8. Fairness model — **BLOCKING DECISION**

### 8.1 The options

| | Model | Bot advantage | Peak load | Policy change |
|---|---|---|---|---|
| **A** | FCFS (status quo) | **Decisive** | Extreme | None |
| **B** | Virtual queue + admission tokens | Reduced, not removed | High | Minor |
| **C** | Apply-then-draw lottery | **Eliminated** | **~200× lower** | **Significant** |
| **D** | Hybrid: split quota between draw and instant | Mostly eliminated | Much lower | Significant |

### 8.2 Why FCFS cannot be rescued

Bots pre-stage form payloads, bypass CAPTCHA, and run dozens of parallel authenticated sessions `[B]`. Every millisecond shaved off the honest user's path is also handed to the bot — which started the race with the forms already filled and fifty runners on the track. **Optimisation cannot close a structural gap.**

### 8.3 The precedent

Korea runs major-holiday KTX booking as an **apply-then-draw lottery** `[B]`. You apply within a window; seats are drawn. Being fast is worth nothing.

Their cautionary number: macro-blocking rose from **81 cases (2020) to 549,032 (Jan–Aug 2025)** `[B]`. A lottery moves the attack from *"book fastest"* to *"enter most times."*

> **The lottery is only as fair as the identity layer beneath it.** This is why §6 is a prerequisite, not a companion feature. India is unusually well placed here: the 2025 Aadhaar mandate already provides the verified-identity substrate needed for one-entry-per-person deduplication — something Korea cannot do as cleanly.

### 8.4 The argument that should persuade the infra team

A lottery is not merely fairer. **It is dramatically cheaper to operate.**

```
  FCFS      1,000,000 requests arriving in ~3 seconds   ≈  333,000 req/s peak
  Lottery   1,000,000 applications over a 10-min window ≈    1,700 req/s peak
                                                            ──────────────────
                                                            ~200× reduction
```

And the nature of the work changes completely:

- An **application is a cheap append** — no inventory contention, no locking, no read-modify-write. It is an insert.
- **The draw is an offline batch.** It runs once, deterministically, against zero concurrent traffic.
- Allocation happens **without a stampede at all** — the core processes the draw result at its own pace.

The peak we currently struggle to serve simply stops existing. We are not buying capacity to survive the spike; we are removing the spike.

### 8.5 Verifiable fairness

A draw invites the suspicion that it was rigged. Remove the suspicion by construction:

```
  1. window closes    → publish  H = hash(sorted application IDs)   (commitment)
  2. draw             → seed from a pre-committed public source
  3. results          → publish seed + algorithm
  4. anyone           → recomputes the draw and verifies their own outcome
```

Users stop having to trust us. Given how much of the current fury is a *trust* problem — the widespread belief that seats vanish because someone is being favoured — this may deliver more perceived improvement than any latency work.

### 8.6 Recommendation

**Option D as the migration path, Option C as the destination.**

Split the Tatkal quota, e.g. 70% drawn / 30% instant FCFS. This hedges the policy risk, preserves a genuine option for last-minute emergency travel (Tatkal's original purpose), and lets us run both models side by side on real traffic to compare outcomes with data rather than argument.

---

## 9. Booking and payment flow

### 9.1 The change

```
  NOW:   allocate ─► HOLD ─► [ payment gateway ~3 min ] ─► commit
                       ▲                              │
                       └────── timeout: release ──────┘        ← race + debited-no-PNR

  TARGET: allocate ─► COMMIT + PNR ─► [ settle async ] ─► done
                                              │
                                              └─ failure ─► compensating cancellation
```

Inventory is committed against a **verified identity**, not against a completed payment. Money is settled afterwards. Non-payment triggers an explicit compensating cancellation that returns the berth through the normal path.

This removes both failure classes at once: no lock is held across a third-party call, and no user is ever debited without a PNR existing.

**Current prototype shape:** the app supports an internal prepaid wallet, **RailwayCoins**. The user tops up before the Tatkal window, the account plane creates a wallet hold and returns a **signed spend token**, and `POST /bookings` verifies that token locally before the berth attempt. The actual wallet debit happens only in the async settlement worker after the berth commit succeeds. That keeps Postgres off the booking commit path while still giving an automatic deduction UX.

### 9.2 What makes it safe

- **Idempotency keys end to end.** Every mutating call carries a client-generated key; replays return the original outcome. "Debited, no ticket" is an exactly-once delivery failure, and this is its fix.
- **Signed spend authorisation.** A booking carries both the booking token and, when the prepaid wallet is used, a signed spend token. The hot path checks signatures only; the account-plane hold/capture/release work happens afterwards in settlement.
- **Reconciliation ledger.** Every allocation and every settlement is double-entry. A daily job proves the two sides agree; a mismatch is an alert, not a customer complaint.
- **Bounded settlement window** with automatic compensation, so an unpaid berth cannot be squatted.
- **Anti-hoarding**, borrowed from Taiwan `[B]`: repeated unpaid bookings suspend booking rights. Taiwan uses six unpaid bookings in a month → one-month suspension. This directly targets inventory-squatting.

### 9.3 The risk to weigh

Committing before settlement means accepting some non-payment. That is a **finance and policy call, not an engineering one** — quantify it from historical data (what share of Tatkal payment attempts currently fail *after* authorisation begins?) and take a number to the decision-makers rather than a principle.

---

## 10. Allocation core

**Shard key:** `(train_no, journey_date)` — mirrors the legacy per-train ownership `[B]`, which is the one incumbent design decision worth preserving.

| Concern | Approach |
|---|---|
| **Concurrency** | Single-writer event loop per shard. No locks — there is nothing to contend. |
| **Allocation** | `(occupancy & request_mask) == 0` → commit via atomic OR. Overlap becomes inexpressible. |
| **Fast reject** | Per-`(train,date,class,quota)` atomic counter. At zero, short-circuit at the edge without touching the core. **This is 99% of T+0 traffic** — the rejection path is the hot path. |
| **Durability** | **DynamoDB conditional write** is the durable commit; Streams are the log. Superseded the WAL — see `docs/07-storage-architecture.md`. |
| **Recovery** | S3 snapshot + Streams replay. State is ~3 GB total, so recovery is fast. |
| **Post-chart writes** | Current booking uses **the same primitive on the same shard** — never a second write path. This is where the CAG found real double-allotments `[A]`. |

### 10.1 The concurrency model — two tiers

The single most important refinement since this document was first written.

```
   request
      │
      ▼  TIER 1 — in-process, lock-free
   ┌──────────────────────────────────────────────────────────┐
   │ fastReject(mask)     per-leg atomic counters   ~0.65 ns   │
   │ scan + CAS           atomic.CompareAndSwapUint64  ~89 ns  │
   │ NO locks · NO allocations · NO network                    │
   └──────────────────────────────────────────────────────────┘
      │  ~99% terminate here (rejected)
      ▼  TIER 2 — cross-process, authoritative
   ┌──────────────────────────────────────────────────────────┐
   │ DynamoDB UpdateItem, ConditionExpression: occ = :old      │
   │ = compare-and-swap evaluated GLOBALLY            ~5 ms    │
   └──────────────────────────────────────────────────────────┘
```

**Why two tiers rather than one.** Tier 1 alone is atomic only within a process, so two tasks would double-book. Tier 2 alone would put a 5 ms network hop in front of 50,000 requests/sec. Together: memory absorbs the stampede, DynamoDB arbitrates the winners.

**Memory is a hint. DynamoDB is truth.** A stale tier-1 view can waste an attempt; it can never double-book, because the condition expression is the gate.

### 10.2 Concurrency guarantees, and what they cost

| Guarantee | Mechanism | Scope |
|---|---|---|
| No two bookings overlap on a berth | `occ & mask == 0` + CAS | Per process (tier 1) |
| Same, across every node | `ConditionExpression: occ = :old` | Global (tier 2) |
| No lost updates | CAS retry on the next berth, never blind retry on the same one | Both |
| No livelock under contention | **Bounded passes** + randomised start offset per caller | Tier 1 |
| No unbounded goroutines | Bounded settler pool with backpressure → `503 Retry-After` | Orchestrator |
| Idempotency across restarts | `ConditionExpression: attribute_not_exists(PK)` + TTL | Global |

**The randomised start offset matters more than it looks.** Without it every concurrent caller scans from berth 0, collides on the same word, and contention is quadratic. Starting each caller at `hash(seed) % berths` spreads them across the array, so most CAS attempts succeed first time.

### 10.3 Measured — the bar to protect

Benchmarked on the current implementation, AMD Ryzen 5 5625U:

```
  10,000 concurrent goroutines, 1,200 berths  →  0 overlap violations, 0 lost updates
  Book (parallel)        89.14 ns/op     0 B/op     0 allocs/op
  Fast reject            0.65 ns/op      0 B/op     0 allocs/op
```

**~11M bookings/sec and ~1.5bn rejects/sec on one laptop core-set — roughly three orders of magnitude above the 50k/s target.**

> **The allocator is not the bottleneck and never will be.** Effort belongs in the HTTP layer, the settler pool and the DynamoDB round trip. Any future change to `internal/alloc` must keep **0 allocs/op**; that number, not latency, is what holds under GC pressure at peak.

---

## 11. Degradation

Define behaviour under overload *now*, because "spinner, then error" is the current answer and it is the worst one.

| Pressure | Behaviour |
|---|---|
| Quota exhausted | Immediate honest reject at the edge; offer waitlist/next draw |
| Core saturated | Shed at admission with a stated position or retry-after — **never** accept then fail |
| Payment provider down | Bookings still commit; settlement queues; users informed |
| UIDAI down | No impact — tokens were issued beforehand (§6) |
| Shard unavailable | Fail only that train; the rest of the network is unaffected |

**Principle: never accept work you cannot complete.** Every "your booking failed after payment" is a promise the system made and broke.

---

## 12. Migration

PRS modernisation is migrating **train by train with load-based testing, not a single national flip** `[B]`. Match that.

```
  Phase 1  shadow    — mirror live traffic, allocate in parallel, compare. Zero user impact.
  Phase 2  canary    — a few low-traffic trains on the new core. Reconcile every booking.
  Phase 3  hybrid    — split Tatkal quota (Option D) on selected routes. Measure fairness.
  Phase 4  expand    — by train, by zone, gated on reconciliation staying clean.
```

**The reconciliation harness is a first-class deliverable, not test tooling.** It is the only thing that will make a cutover defensible.

---

## 13. SLOs

| Metric | Target |
|---|---|
| **Oversell rate** | **0. Not "low."** |
| Debited-without-PNR | 0 |
| p99 allocation latency | < 50 ms |
| p99 fast-reject latency | < 10 ms |
| Availability read staleness | < 2 s, and displayed |
| Draw reproducibility | 100% independently verifiable |

Oversell and debited-without-PNR are correctness invariants. Any non-zero value is an incident, never a budget.

---

## 14. Open decisions

| # | Decision | Owner | Blocks |
|---|---|---|---|
| 1 | **Layer 1 only, or Layer 1 + 2?** | Us / CRIS | Everything below §7 |
| 2 | **Is non-FCFS permissible?** | Railway Board | §8, the largest lever |
| 3 | Commit before settlement — acceptable non-payment risk? | Finance | §9 |
| 4 | Real peak traffic profile and bot fraction | Us — **measure** | All sizing |
| 5 | Actual quota tables per train/class | CRIS | Allocation core |
| 6 | Aadhaar storage and audit model | Compliance | §6 |
| 7 | Hybrid split ratio, if Option D | Railway Board | §8.6 |

Items 1, 2 and 4 are blocking. **Item 4 is ours and we should start measuring immediately** — every public capacity figure is a press release, and they contradict each other badly (7,200 / 25,000 / 30,000 / 32,000 bookings per minute all appear in official-ish sources).

---

## 15. Fairness pipeline — where each borrowed mechanism sits

`docs/04-international-comparison.md` chose what to borrow. This is where each piece belongs in the request path, and — honestly — whether it is wired in yet.

```
   ① identity          pre-issued signed token           Ticketmaster (Verified Fan)
        ↓
   ② order             randomised queue position         Ticketmaster
        ↓
   ③ station share     max-min progressive filling       networking theory
        ↓
   ④ fit               bitmask AND + CAS                 ours
        ↓
   ⑤ choice            fragmentation-aware best-fit      ours
        ↓
   ⑥ commit            DynamoDB conditional write        ours
        ↓
   ⑦ pay               settle after allocation, deadline KORAIL
        ↓
   ⑧ miss              auto-fulfilled candidate waitlist China 12306
        ↓
   ⑨ prove             commitment hash + published seed  SEBI IPO allotment
```

### Implementation status — as of 2026-08-24

| # | Mechanism | From | Code | Wired into booking? |
|---|---|---|---|---|
| ① | Pre-issued signed token | Ticketmaster | `internal/token` | ✅ Yes — verified before allocation |
| ② | **Randomised queue position** | **Ticketmaster** | `internal/queue` | 🔴 **No — endpoint only** |
| ③ | **Max-min progressive filling** | **networking** | `internal/fairness` | 🔴 **No — endpoint only** |
| ④ | Bitmask fit + CAS | ours | `internal/alloc` | ✅ Yes |
| ⑤ | Fragmentation-aware best-fit | ours | `internal/alloc` | ✅ Yes — `StrategyBestFit` |
| ⑥ | Conditional-write commit | ours | `internal/store` | ✅ Yes |
| ⑦ | Pay after allocation + deadline | KORAIL | `internal/booking` | ✅ Yes — verified end-to-end |
| ⑧ | Auto-fulfilled waitlist | China 12306 | `internal/booking/waitlist.go` | ✅ Yes |
| ⑨ | Verifiable draw | SEBI | `internal/verify` | ✅ Correct; used by ② when wired |
| — | Unpaid-booking penalty | Taiwan TRA | — | ❌ Not built |
| — | Group cap + staggered release | KAI Indonesia | — | ❌ Not built |

### 🔴 The gap that matters

**Steps ② and ③ — the two mechanisms the entire fairness thesis rests on — exist as library functions and standalone HTTP endpoints, but do not govern who gets a berth.**

`POST /bookings` today is still **first-come-first-served**: whichever HTTP request reaches the allocator first wins. `queue.Assign` is called only from `verify.Draw` and `POST /queue/assign`; `fairness.ProgressiveFill` only from `POST /fairness/progressive-fill`. Neither package is imported by `internal/booking`.

**Consequence for the claims in `PLAN.md` §2:**

| Claim | Provable today? |
|---|---|
| 1 — zero oversell | ✅ Yes |
| 4 — more passengers, same train | ✅ Yes (`StrategyBestFit` is wired) |
| 5 — nobody worse off | ✅ Yes |
| **2 — bots gain nothing** | 🔴 **No.** FCFS still governs; a fast client still wins |
| **3 — fair across stations** | 🔴 **No.** No station share is applied at booking time |

Calling the standalone endpoints demonstrates that *the algorithms work*. It does not demonstrate that *the system uses them* — and a judge who reads the handler will see that immediately.

### What wiring them requires

**② Randomised order.** Admission assigns a position at token-issue or window-open, signs it into the token, and the allocator refuses tokens whose position has not yet been admitted. Positions are released in waves. This is the `OrderPolicy` (`arrival` | `randomised`) flag from `CODEX-REVIEW.md` §2 — which also restores the comparison the legacy mode used to provide.

**③ Station share.** Progressive filling runs **per shard, once per window**, producing a per-origin allocation budget. The allocator then decrements that budget before attempting a berth. It is a pre-computed quota, not a per-request computation, so it costs nothing on the hot path.

Neither is large. Both are the difference between a demo and the thesis.
