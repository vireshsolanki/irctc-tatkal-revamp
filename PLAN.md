# Tatkal Revamp — Hackathon Build Plan

**Context:** hackathon submission. Time-boxed, must be demoable, must survive judges' questions.
**Docs:** [`docs/01-research-dossier.md`](docs/01-research-dossier.md) · [`docs/02-how-it-works.md`](docs/02-how-it-works.md) · [`docs/03-hld.md`](docs/03-hld.md) · [`docs/04-international-comparison.md`](docs/04-international-comparison.md) · [`docs/05-india-compliance.md`](docs/05-india-compliance.md) · [`docs/06-japan-switzerland.md`](docs/06-japan-switzerland.md)

---

## 1. The one thing that decides whether we win

Most entries in this space show a working booking site. **A working booking site proves nothing** — IRCTC already works, most of the time.

We win by **proving a delta with numbers**. We do **not** build a second legacy application — we build one forward system and prove the delta with **strategy flags on the same code path**.

```
                  ┌────────────────────────────────────────┐
   same JMeter ──►│  order=arrival  berth=first-fit         │──► models the status quo:
   load           │                                         │    bots win, fragmentation
                  ├────────────────────────────────────────┤
                  │  order=randomised  berth=best-fit       │──► 0 oversell, bots gain
                  │                                         │    nothing, more tickets
                  └────────────────────────────────────────┘
```

**One binary, one code path, a config flag.** Every claim in §2 stays measurable, and we spend zero hours re-creating a system we are trying to replace.

> **Scope decision:** we are building the best forward system, not a replica of the old one. `internal/booking/legacy.go` and the `mode=legacy` branch are removed — see `CODEX-REVIEW.md` §2.

---

## 2. The five claims we prove

Each is a number on a slide, produced live by JMeter.

| # | Claim | Metric | Evidence |
|---|---|---|---|
| **1** | **Zero oversell, structurally** | Overlap violations: legacy `>0`, ours **`=0`** | T1 soak + invariant checker |
| **2** | **Bots gain nothing** | Bot win-rate: legacy ≫ fair share, ours ≈ fair share | T4 |
| **3** | **Fair across boarding stations** | **Jain's index ~0.3 → ~0.95** | T5 |
| **4** | **More passengers, same train** | Tickets sold **+X%** | T7 |
| **5** | **Nobody is worse off** | Tickets sold ≥ FCFS baseline; no new failure class | **T8 regression gate** |

Claims 4 and 5 are our original contributions. Claim 5 exists because **fairness that costs capacity is an own goal** — see §9.

> 🔴 **Implementation status (2026-08-24):** claims 1, 4 and 5 are provable against the current build. **Claims 2 and 3 are not yet** — `internal/queue` and `internal/fairness` are implemented but not wired into the booking path, so `POST /bookings` is still first-come-first-served. See `docs/03-hld.md` §15 for the pipeline and what wiring them requires.

### 2.1 Why claim 2 matters — Railways' own published numbers

Indian Railways released enforcement data for **July–December 2025**:

| Metric | Value |
|---|---|
| Suspicious user IDs deactivated | **3.03 crore** (~30 million) |
| Further accounts pushed to revalidation | 4.86 crore |
| Suspicious email domains blocked | 12,819 |
| **Malicious bot requests blocked (6 months)** | **60.43 billion** |

Monthly share of *all* traffic that was automated:

```
  Oct 2025    17.00 bn of 24.04 bn requests   ≈ 71% bots
  Nov 2025    14.03 bn of 20.07 bn            ≈ 70% bots
  Dec 2025     7.25 bn of 14.28 bn            ≈ 51% bots
```

> **Roughly seven in ten requests hitting IRCTC are automated.** This is Indian Railways' own figure, not a blog estimate — and it independently corroborates the USENIX Security 2024 finding that 83.4% of entertainment-site traffic is automation.
>
> Bots are not a fringe nuisance to be mitigated. **They are the dominant traffic profile**, and no amount of throughput fixes that.

Supporting evidence that the identity layer works: Aadhaar OTP is live on **322 trains**, and Railways reports **confirmed Tatkal availability time up ~65%** where it operates.

---

## 3. THE ALGORITHM STACK — what we actually build

Decided. Not a menu.

| # | Layer | Job | Algorithm | Cost | Origin |
|---|---|---|---|---|---|
| 0 | **Admission** | Is this a real, entitled person? | Signed pre-issued token, verified at edge | O(1) | ours |
| 1 | **Fairness — order** | Who goes first? | **Randomised queue position** (seeded Fisher–Yates) | O(n) | **Ticketmaster** |
| 2 | **Fairness — across stations** | How many for each boarding point? | **Max-min fair progressive filling** | O(B·D) | networking theory |
| 3 | **Reject** | Is it sold out? | Per-leg atomic counter, short-circuit | **O(1)** | ours |
| 4 | **Allocation — fit** | Does this berth work? | **Bitmask AND, commit by atomic OR/CAS** | **O(1)** | ours |
| 5 | **Allocation — choice** | *Which* berth do we give? | **Fragmentation-aware best-fit** | O(B) | **ours (novel)** |
| 6 | **Availability** | How many seats A→D? | Popcount over leg columns | O(B/64) | ours |
| 7 | **Waitlist** | Sold out — now what? | **Auto-fulfilled candidate queue** | O(1) amortised | **China 12306** |
| 8 | **Verification** | Prove we didn't cheat | Merge-sort canonicalisation → commitment hash → published seed | O(n log n) | SEBI model |
| 9 | **Measurement** | Prove it's fairer | **Jain's fairness index** | O(n) | networking theory |

### 3.1 The correctness core (layers 3–5)

A berth is one 64-bit word — one bit per leg. A journey is a mask.

```
  legs:      NDLS──1──CNB──2──ALD──3──MGS──4──PNBE

  berth 25   occupancy = 0110       (CNB→MGS booked)
  request    ALD→PNBE  = 0011

  fits?      0110 & 0011 = 0010 ≠ 0   →  NO, leg 3 clashes
  commit     occupancy |= mask         →  one atomic OR
```

```go
func (inv *Inventory) Book(mask uint64) int {
    for l := 0; l < inv.legs; l++ {                          // O(1)-ish exact reject:
        if mask&(1<<l) != 0 && atomic.LoadInt64(&inv.legFree[l]) == 0 {
            return -1                                        // 99% of T+0 traffic
        }
    }
    for i := range inv.berths {
        for {
            occ := atomic.LoadUint64(&inv.berths[i])
            if occ&mask != 0 { break }                       // clashes, next berth
            if atomic.CompareAndSwapUint64(&inv.berths[i], occ, occ|mask) {
                decLegs(inv, mask)
                return i                                     // won, lock-free
            }
        }
    }
    return -1
}
```

**Double-booking becomes unrepresentable, not merely unlikely.** This is the direct fix for the double-allotments the CAG documented in 2006 — Bokaro→Patna and Ranchi→Patna handed the same berths.

**Sizing:** ~5,000 reserved trains × ~1,200 berths × 8 bytes × 60 days ARP ≈ **3 GB for the entire national inventory.** It fits in RAM. Hence no database in the hot path, no Redis in the allocation path, no distributed locks.

### 3.2 Our novel contribution — fragmentation-aware berth selection (layer 5)

Knowing which berths *fit* still leaves the question of which one to *give*. Nobody in this space treats that as an optimisation, and it is where real capacity hides.

```
   Request: ALD→MGS (leg 3 only). Two berths fit:

   berth 25   [ 1 | 1 | 0 | 0 ]   ← already busy on legs 1,2. Adjacent. Snug.
   berth 99   [ 0 | 0 | 0 | 0 ]   ← pristine

   first-fit takes 99  →  burns a whole berth on a one-leg hop.
                          A future NDLS→PNBE passenger now has nowhere to sit.
   best-fit  takes 25  →  packs tight, keeps 99 whole for a long journey.
```

This is **online interval-graph colouring**. Offline it is optimally solvable by greedy-on-start-time; online — bookings arrive one at a time and cannot be reassigned — first-fit is provably O(log n)-competitive. We implement a best-fit heuristic: score candidates by adjacency to existing bookings, prefer the tightest fit, hold unfragmented berths in reserve for long journeys.

```go
score := bits.OnesCount64(occ)   // prefer already-busy berths; keep empty ones whole
```

Build it as a **pluggable strategy** (`random` / `first-fit` / `best-fit`) so the demo switches live and the number moves on screen.

### 3.3 Fairness across stations (layer 2)

A train is a network: **legs are links with capacity, journeys are flows consuming every link they cross.** That makes fair seat allocation the bandwidth-allocation problem, solved in the 1980s as **max-min fairness** via **progressive filling**.

```go
for {
    pick := -1
    for i, d := range demands {
        if alloc[i] >= d.Want || !fits(remaining, d.Mask) { continue }
        if pick == -1 || alloc[i] < alloc[pick] { pick = i }   // least-satisfied first
    }
    if pick == -1 { break }
    alloc[pick]++
    consume(remaining, demands[pick].Mask)
}
```

The guarantee, and the sentence to say out loud:

> **No demand can be increased without decreasing another demand that is already smaller.**

Today Delhi's sheer volume drowns Ranchi. Under progressive filling, Ranchi is served up to its fair share first, and a station wanting less than its share automatically donates the surplus — **so fairness costs no capacity.**

### 3.4 What we deliberately do NOT build

- Locks or mutexes in the allocation path
- A database in the hot path — it's 3 GB, it lives in RAM
- Redis as the source of truth for berth state
- Kafka, ShardingSphere, service mesh in the first shipping cut
- A linked list of booked segments per berth (more code, slower, needs locking, less safe)
- A second write path for post-chart booking — it calls the same function

**Merge sort is not the allocation algorithm.** Sorting answers "what order?"; this problem asks "do these overlap?" Merge sort appears once, in layer 8, to canonicalise applications before hashing so the fairness commitment reproduces across machines. That is its entire role.

---

## 4. WHAT WE COPY, AND FROM WHOM

**We are borrowing design principles and building them ourselves.** No foreign technology is integrated, licensed, or procured.

| From | What we take | Why it wins | Compliance |
|---|---|---|---|
| **Ticketmaster** 🇺🇸 | **Randomised queue position** — position assigned at random, not by arrival | Destroys the bot speed advantage with **almost no UX change**. User still books at 10:00, still gets an answer in seconds | 🟢 Clear |
| **KORAIL** 🇰🇷 | **Pay after allocation**, with a claim deadline that returns unclaimed seats | Removes the lock-across-payment race *and* the debited-no-PNR class | 🟢 Clear — and the RBI-compliant option |
| **12306** 🇨🇳 | **Auto-fulfilled candidate waitlist** — state your preference once, system matches cancellations for you | Fixes TQWL. China reports **~80% fulfilment**; India's TQWL almost never clears | 🟢 *without* their auto-debit — see §10 |
| **Taiwan TRA** 🇹🇼 | **Unpaid-booking penalty** — repeat non-payment suspends booking rights | Kills inventory squatting. Near-zero effort | 🟡 needs appeal path |
| **KAI** 🇮🇩 | **10% group-booking cap** + **staggered release by departure date** | Anti-bulk; spreads load across days instead of one instant | 🟢 Clear |
| **SEBI** 🇮🇳 | **The audited computerised lottery principle** | Our strongest argument — see §5 | 🟢 Already Indian law |
| **SBB** 🇨🇭 | **An official, cached availability API** | **Takes traffic back from scrapers.** Nobody scrapes SBB because nobody needs to — they publish ~6 GB of open data with real-time APIs | 🟢 Clear |
| **JR East/Central** 🇯🇵 | **Non-reserved capacity as a real product** | An honest, visible trade-off ("you may stand") beats an invisible one ("you may lose to a bot") | 🟡 Policy |
| **JR MARS / CONCERT** 🇯🇵🇮🇳 | **Single-writer partitioned inventory core** | MARS: running since 1960, current generation 2002, **1.9M tickets/day**. Evidence, not opinion | 🟢 |
| **Networking theory** | **Max-min fairness**, **Jain's index** | Provable fairness plus a standard metric we didn't invent | 🟢 |

### What we explicitly reject

| Rejected | From | Why |
|---|---|---|
| Auto-debit on candidate match | China | **RBI requires 24h pre-debit notice; they fulfil 20 min before departure.** Arithmetically impossible here |
| Prepayment on application | China | Holding funds pre-service → RBI nodal/escrow + refund obligations. Taiwan's penalty achieves the same for free |
| Yield-management pricing | Europe | Government decision. Rations by wealth. Out of scope |
| CAPTCHA as a defence | everyone | Commercial solving services defeat it — USENIX documents this as routine |
| Capacity-only modernisation | Bangladesh | See §11. The lesson, not the model |

---

## 5. Our strongest argument is Indian, not foreign

The obvious attack: *"you can't allocate a public service by chance."*

**SEBI already mandates exactly this.** When a mainboard IPO's retail portion is oversubscribed, allotment is by **computerised draw of lots, run by the registrar and audited by the stock exchange.**

| SEBI IPO allotment | Our Tatkal design |
|---|---|
| Oversubscribed → computerised draw of lots | Oversubscribed → randomised queue |
| **Equal chance regardless of application size** | **Equal chance regardless of speed** |
| Goal: maximise unique investors served | Goal: max-min fairness across passengers |
| Secure random algorithm, exchange-audited | Published commitment + verifiable seed |

DDA housing draws and RTE school admissions work the same way.

> **Lead with this, not with Korea.** India already allocates scarce, valuable public resources by audited computerised lottery — deliberately, so that trying harder doesn't improve your odds. We propose the identical principle for berths. It is a Railway Board policy decision, not a legal question.

---

## 6. Scope

### In — P0 (no demo without these)
Allocation core (bitmask, sharded by `(train,date)`, single-writer) · **shard-ownership guard (§7.3)** · order/berth strategy flags · randomised queue · mock identity issuing signed tokens · **pre-funded RailwayCoins wallet with signed spend tokens** · mock gateway latency/failure mode for soak tests · async payment saga with idempotency · availability read API · **invariant checker** · JMeter suites · metrics endpoint

### New infrastructure requirement

The first deployable version is **AWS-first** and must run on **Amazon ECS**.

- **Compute:** ECS services for API/admission, shard owners, async settlement workers, and read/feed workers
- **Frontend deploy:** ship the Next.js frontend through **SST on AWS**, behind the same ALB as the backend, so `/api/*` and `/auth/*` stay same-origin in production
- **Traffic:** ALB in front of stateless HTTP services; route each booking request deterministically to the owning shard owner
- **Persistence — three planes:** **DynamoDB** for allocation, **Postgres + Redis** for user accounts, in-process cache for reads. See `docs/07-storage-architecture.md`
- **The app tier holds only rebuildable cache**, so spot instances are safe by construction
- 🔴 **Neither Postgres nor Redis may be reachable from the booking commit path.** Both can be down at 10:00:00 and bookings still succeed
- **Queue position and session are signed token claims** — stateless cannot go down
- **Hot path constraint:** berth allocation itself still stays **in-memory + WAL**, not in Postgres transactions and not in Redis data structures
- **Scalability rule:** scale reads horizontally through feed/cache layers; scale writes by adding more shard owners, not by fan-out on the same shard
- **Packaging:** one container image, multiple ECS task roles/modes
- **Local replication:** LocalStack mirrors **DynamoDB + S3 + SQS/DLQ** for functional tests. The ECS/Fargate stack stays as checked-in templates because LocalStack Community does not implement ECS end to end.

### In — P1 (high demo leverage)
Berth-selection strategies (`random`/`first-fit`/`best-fit`) · max-min progressive filling · Jain index reporting · live dashboard · fragmentation visualiser · public draw-verification endpoint · **public availability feed (§6.1)**

### In — P2 (only if ahead)
Candidate/auto-fulfil waitlist · chart freeze + Tatkal release-to-waitlist (the CAG leak) · WAL persistence + crash-recovery demo · multi-shard across processes

### Out — say so plainly
Real Aadhaar/UIDAI (mocked; compliance is a genuine gate) · real payment gateway · RAC · multi-datacentre replication · migration tooling

> **Judges respect a clean scope line more than a half-working feature.** Rehearse: *"deliberately out of scope, here's where it's designed, here's what shipping it needs."*

### 6.1 The availability feed — cheapest win in the plan

Railways' own figure: **~70% of inbound traffic is automated** (§2.1). Much of it is not booking at all — it is **bots polling availability**, because no sanctioned way to obtain it exists.

Switzerland's answer: publish it. **opentransportdata.swiss** carries ~6 GB of machine-readable data, and **developer.sbb.ch** offers official journey-information and real-time SIRI APIs. **Nobody scrapes SBB, because nobody needs to.**

```
   Today          10,000 bots  ──► scrape HTML at machine speed
                                   adversarial · uncacheable · unidentifiable
                                   fought with Akamai, CAPTCHAs, IP bans

   With a feed    10,000 apps  ──► one cached, rate-limited, keyed API
                                   cooperative · CDN-cacheable · identifiable
                                   costs almost nothing to serve
```

> **You cannot ban your way out of scraping demand. You can only serve it more cheaply than it can be stolen.**

Three reasons this is nearly free for us:

1. **We already built it.** Availability is a popcount projection off the allocation core's change stream (`03-hld.md` §7). **That projection *is* the feed** — it needs an HTTP handler and a cache header, not a new subsystem.
2. **It makes enforcement honest.** Once a legitimate channel exists, residual scraping is unambiguously bad faith and far easier to justify blocking.
3. **It demos well.** Fold into **T6**: serve the read load from the feed under full write load and show the write path never notices.

Grounded in a working national precedent, not invented for a pitch. Detail in `docs/06-japan-switzerland.md` §4.2.

---

## 7. Architecture

```
   JMeter / clients ─► ALB / Edge ─► ECS API / Admission ─► ┌─ Token Service        (signed pass, pre-issued)
                        (token check,                         ├─ Queue Randomiser     (Fisher–Yates position)
                         rate limit, cache)                  ├─ Booking Orch.        (saga)
                                                             ├─ SHARD OWNERS         (in-memory bitmaps, CAS, WAL)
                                                             ├─ Payment Saga         (async settle + compensate)
                                                             ├─ Availability / Feed  (popcount projection, cached)
                                                             └─ Metrics / Dashboard
                                                                          │
                                                                          ▼
                                          Postgres (control plane) · Redis (cache) · WAL files · Invariant Checker
```

**Stack:** Go for the allocation core — a tight in-memory state machine is exactly what it's for, and it ships as one binary. Deploy it as **one container image on Amazon ECS**, with different task roles selected by mode or command. **Override the language only if the team is already materially faster elsewhere**; the design is language-agnostic, the allocator is not.

**Persistence:** **DynamoDB conditional writes are the durable commit; DynamoDB Streams are the append-only log.** In-memory bitmaps are a tier-1 reject filter, not the source of truth. **Postgres and Redis serve the account plane only** — user management, OTP, sessions — and are never consulted during a booking commit. Nothing durable lives on the app tier.

### 7.1 AWS deployment shape

| Layer | AWS choice | Notes |
|---|---|---|
| Public ingress | **ALB** | Terminates HTTP(S), routes to ECS services |
| Stateless API | **ECS Service** | Admission, token validation, queue ordering, booking API |
| Shard owners | **ECS Service / task set** | Each task owns a subset of `(train,date,class)` shards; single writer per shard |
| Read/feed path | **ECS Service** + **Redis** | Serve cached availability/feed reads without touching shard hot path |
| **State + WAL** | **DynamoDB** (single table, on-demand + explicit `WarmThroughput`) | Conditional writes = distributed CAS. Berth in the partition key to avoid hot partitions |
| Change stream | **DynamoDB Streams** | Feeds availability projections |
| Snapshots | **S3** | Cold-start warming; no attached volumes |
| Cache / booking limiter | **In-process** | Per-node, rebuildable |
| **User accounts, passengers, history, consent** | **RDS for PostgreSQL** | Relational; DPDP access and erasure rights |
| **OTP, session revocation, login throttle** | **ElastiCache for Redis** | Short TTL, shared across nodes |
| Metrics / logs | **CloudWatch** | Request rates, rejects, sold tickets, oversells, shard health |

### 7.2 Routing rule

**Every booking request routes to exactly one shard owner.** We do **not** fan out a booking request to multiple workers. Scale comes from more shard owners, not more contenders on the same shard.

### 7.3 Ownership — solved by conditional writes

Previously this section demanded a single allocator task, a shard router and ownership leases, because `CompareAndSwapUint64` is atomic within one address space only.

**A DynamoDB conditional write is the same compare-and-swap, evaluated globally.** So:

- **Allocator tasks scale horizontally.** No router, no leases, no startup guard.
- **A killed spot instance loses nothing** — it held only cache.
- `internal/cluster` is deleted; it existed solely to simulate ownership.

### 7.4 The two-tier rule

```
   TIER 1  in-memory bitmap   → rejects ~99% of peak traffic, no network, nanoseconds
   TIER 2  DynamoDB cond. write → the authoritative commit, ~5 ms, only for winners
```

**Memory is a hint. DynamoDB is truth.** A stale cache can waste an attempt; it can never double-book, because the condition is the gate.

**The pre-issued booking token is what keeps the account plane out of this path.** The token asserts identity, class and entitlement as signed claims, so booking never queries the user table. Postgres and Redis can both be down at 10:00:00 and every booking still completes.

A train's Tatkal quota is ~100 berths, so **at most ~100 writes can succeed** out of 50,000 requests. The reject ratio is what makes both the latency and the bill work — **monitor it as a first-class metric.**

> 🔴 **Warm-throughput trap.** A new on-demand table starts at ~**4,000 write units/sec**, and AWS throttles when traffic exceeds **double the previous peak within 30 minutes**. Tatkal goes from idle to a national stampede in one second — the pathological case. Set `WarmThroughput` explicitly, and rely on tier 1 keeping the spike away from the table entirely.

---

### 7.5 Compute and scaling — 🔴 spot is wrong for the window

**Reactive autoscaling cannot work for Tatkal.** Traffic goes from near zero to peak in **one second**. CloudWatch metrics are minute-granularity and an ECS scale-out takes 30 s–2 min — the burst is over before any policy reacts.

> **Scheduled scaling is not an optimisation here, it is the only mechanism that works.** The saving grace is that Tatkal windows are fixed and known: 10:00 AC, 11:00 non-AC, every single day. We never have to *predict* the spike — we already know when it is.

#### Why not Spot during the window

AWS documentation is explicit: **"Fargate and Amazon EC2 don't replace Spot capacity with on-demand capacity."** If `FARGATE_SPOT` has no capacity at 09:55, you do not get on-demand instead — **you simply run short**, at a fixed-time national event you cannot reschedule.

Two further reasons, specific to our design:

1. A reclaimed node drops in-flight connections. Data is safe (DynamoDB holds truth) but those users see an error at the only moment that matters.
2. A replacement node starts **cold** and must warm from the S3 snapshot plus Streams replay before it can serve. During a 60-second burst, a warming node is not capacity — it is a task failing health checks.

#### The topology

| Tier | 09:30–11:45 (windows) | Off-window | Why |
|---|---|---|---|
| **Allocator / API** | 🔴 **100% on-demand** | Spot + small on-demand base | Interruption is user-visible at the worst moment |
| **Read / feed** | On-demand base + Spot | Mostly Spot | Losing a read node sheds capacity, not correctness |
| **Settlement workers** | On-demand base + Spot | Spot | Work is queued and idempotent; a killed job retries safely |
| **Projection / snapshot** | Spot | Spot | Entirely restartable |

ECS capacity provider strategy expresses this directly — `base` guarantees on-demand tasks before any Spot weighting applies:

```jsonc
// Allocator service, during the window
"capacityProviderStrategy": [
  { "capacityProvider": "FARGATE",      "base": 20, "weight": 1 }
]

// Allocator service, off-window
"capacityProviderStrategy": [
  { "capacityProvider": "FARGATE",      "base": 2,  "weight": 1 },
  { "capacityProvider": "FARGATE_SPOT", "base": 0,  "weight": 4 }
]
```

#### The schedule

```
  09:30 IST   scale allocator up      ← 30 min ahead, so caches warm before traffic
  10:00 IST   ██ AC Tatkal window
  11:00 IST   ██ non-AC Tatkal window
  11:45 IST   scale back down
```

```bash
aws application-autoscaling put-scheduled-action   --service-namespace ecs   --scalable-dimension ecs:service:DesiredCount   --resource-id service/tatkal/allocator   --scheduled-action-name tatkal-window-up   --schedule "cron(0 4 * * ? *)"   --scalable-target-action MinCapacity=20,MaxCapacity=40   # 04:00 UTC = 09:30 IST
```

> **Schedules are in UTC.** 09:30 IST is 04:00 UTC. Get this wrong and you pre-scale five and a half hours late — the same IST/UTC trap already flagged in `CODEX-REVIEW.md` §5.4.

**Warm-up is a first-class requirement, not a side effect.** A task scaled up at 09:30 must load its snapshot and replay Streams, and `/healthz` must report *not ready* until it has. Pre-warm DynamoDB in the same window (§7.4).

---

## 8. Build phases

Priority-ordered, not clock-ordered. **Do not start a P1 item while any P0 is open.**

### P0
| # | Task | Serves |
|---|---|---|
| 1 | Train model: profile, stops, legs, berths; 3 seed trains | fixtures |
| 2 | Allocation core: bitmask fit + CAS commit, sharded | the heart |
| 3 | **Invariant checker** — scan all berths, assert zero overlap | Claim 1 |
| 4 | Legacy mode: FCFS + lock across payment + 3-min timeout | the foil |
| 5 | Mock payment gateway, tunable latency/failure | Claims 1, 5 |
| 6 | Async payment saga: commit → settle → compensate; idempotency keys | correctness |
| 7 | Token service: signed pass, pre-issued, entitlement in claims | Claim 2 |
| 8 | **Randomised queue position** | Claim 2 |
| 9 | Availability API (popcount) | completeness |
| 10 | JMeter suites T1–T8 | all claims |
| 11 | Metrics: req/s, allocations, rejects, oversells, tickets sold | the slides |
| 12 | **AWS ECS deployment shape** — container entrypoints, shard-owner routing, ALB-facing API split | real deployment |
| 13 | **Postgres + Redis integration** — control plane in Postgres, cache/rate-limit/feed in Redis | real deployment |

### P1
| # | Task | Serves |
|---|---|---|
| 14 | Berth-selection strategies, switchable at runtime | **Claim 4** |
| 15 | Max-min progressive filling across boarding stations | **Claim 3** |
| 16 | Jain's fairness index in metrics | **Claim 3** |
| 17 | Live dashboard | demo |
| 18 | Berth-calendar fragmentation visualiser | demo |
| 19 | Draw-verification endpoint | trust |
| 20 | **Public availability feed** — cached, keyed, rate-limited (§6.1) | anti-scrape |

### P2
Candidate waitlist · chart freeze + Tatkal release · WAL + recovery · multi-process shards · ECS shard rebalance tooling

---

## 9. Do no harm

**The people complaining today are not complaining about unfairness. They are complaining about broken promises** — money taken with no ticket, availability that wasn't true, a payment page that hung.

That splits our work by risk:

| Fix type | Who loses | Risk |
|---|---|---|
| **Reliability** — CAS correctness, payment decoupling, honest availability, idempotency | **Nobody.** Purely additive | ~zero |
| **Fairness** — randomised queue, max-min | **People who win today.** Redistributive by definition | real |

**Ship reliability first, fairness behind a flag.** If time runs short, we still have an unambiguous win.

### New problems we could create, and the guard for each

| New problem | Guard |
|---|---|
| "I used to get tickets by being quick" | **Randomised queue** — instant answer, no waiting. Plus hybrid instant slice |
| **"My mother is ill, I can't wait for a draw"** | Randomised queue needs no waiting at all. This is why we chose it over a full lottery |
| **"Fewer seats than before"** | **Surplus sweep + T8 regression gate.** Fairness that costs capacity does not ship |
| "I don't know if I got it" | Answer in seconds, honest status throughout |
| "No Aadhaar, no signal" | Counter path untouched — a live grievance we must not deepen |
| "The draw is rigged" | Published commitment hash + verifiable seed |

### The principle to state in the demo

> **No one should be worse off than random.** Today a passenger at a small station has effectively zero chance against Delhi's volume and Delhi's bots. Our design lifts them to at least their fair share. Nobody is pushed *below* a coin flip — some people just stop getting far more than one.

---

## 10. Compliance — the mechanism, not its passport

We import nothing, so vendor and procurement rules are moot. **But a borrowed mechanism does not become lawful because we wrote the code.**

| Ours to satisfy | Requirement | How our design meets it |
|---|---|---|
| **Aadhaar** | Never store the number | Offline verification / VID / salted hash. **Also keeps UIDAI out of the 10:00 peak** — compliance and performance want the same thing |
| **DPDP** | Consent, purpose limitation, SDF duties | Notice + purpose limits. **No behavioural profiling of children** — constrains bot-detection biometrics |
| **CERT-In** | 180-day logs in India | Our append-only WAL satisfies it by construction |
| **CERT-In** | Clock sync to NIC/NPL NTP | **A feature, not a burden** — a government-traceable clock is what makes "the window closed at 10:10:00" defensible |
| **RBI** | Payment data in India only | Inventory core holds **no payment data at all**; regulated surface shrinks to settlement |
| **RBI** | 24h pre-debit notice on e-mandates | **Why we use Korea's pay-after-win, not China's auto-debit** |

---

## 11. Risks

| Risk | Mitigation |
|---|---|
| **Pretty UI before the core** | P0 is all backend. Dashboard is P1. Hold the line |
| **JMeter left to the end** | It *is* the evidence. T1 running by end of day one |
| **JMeter client is the bottleneck** | Separate machine; verify the rig before trusting any number |
| **Claim 4 shows no improvement** | Depends on O–D mix. Test early; if flat, demote and lead with 1–3 |
| **Fairness costs capacity** | **T8 gate.** If it costs capacity, cap the fairness — don't ship it |
| **"You just rebuilt IRCTC"** | The comparison harness answers it. Show, don't argue |
| **"Lottery isn't allowed"** | SEBI precedent (§5). And randomised queue isn't a lottery at all |
| **ECS scales stateless tasks but not shard ownership by magic** | Treat shard ownership as a routing/control-plane problem. Never broadcast bookings across tasks |
| **DynamoDB throttles the 10:00 spike** | Explicit `WarmThroughput` + tier-1 filter keeps the burst off the table (§7.4) |
| **Tier 1 stops filtering, DynamoDB bill explodes** | Reject ratio is a monitored metric with an alarm |
| **Cold spot node serves wrong availability** | `/healthz` reports NOT ready until S3 snapshot + Streams replay completes |
| **Postgres or Redis creeps into the booking path** | Load test with both stopped must still pass T1–T8 |
| **DPDP erasure request across denormalised items** | User data lives in Postgres precisely so erasure is a cascading delete, not a scan |
| **Unbounded in-memory maps and goroutines** | TTL reapers and a bounded settler pool — `CODEX-REVIEW.md` §3 |
| **Postgres gets dragged into booking hot path** | Hard rule: control plane only. Allocation does not wait on a relational transaction |

---

## 12. Defending the design

**"Railways has thousands of engineers. Why hasn't this been done?"**
> Much of it is policy, not engineering. Moving off first-come-first-served needs Railway Board approval, not a better algorithm. What *is* engineering — payment decoupling, the overlap invariant — is exactly what we built. The CAG documented the double-allotment bug in 2007 with real passengers; we fix it structurally.

**"Isn't a lottery unfair? I need a ticket today."**
> We didn't build a lottery. Randomised queue position means you still book at 10:00 and get an answer in seconds — the only change is that arriving at 10:00:00.003 stops beating 10:00:00.900. And the status quo isn't fair to you either: today that ticket goes to a bot with fifty sessions.

**"Is random allocation even legal here?"**
> SEBI mandates it for oversubscribed IPOs — computerised draw of lots, exchange-audited, equal chance regardless of application size. DDA housing and RTE admissions too. It's a policy decision, not a legal question.

**"Japan and Switzerland have better systems — why not just copy them?"**
> They don't have better *booking* technology. Japan's core dates from 1960 and its current generation from 2002. **They designed the scarcity out rather than out-engineering it** — Switzerland runs a train every 30 minutes and doesn't allow seat reservation at all; their trains cannot sell out. But **Swiss trains sell seats for hours; Indian trains sell beds for nights.** You cannot stand for 30 hours to Guwahati, and you cannot run 48 daily trains on that corridor. **India has to allocate — the only question is whether it allocates fairly.** What we did take: Japan's evidence that you shouldn't rewrite a well-partitioned core, and Switzerland's open availability data.

**"Why not just add servers?"**
> None of the documented failures are throughput failures. They're boundary failures — a lock held across the wrong call, two write paths on one berth. **Bangladesh doubled capacity to 100,000 users and 8,000 tickets/min, earned praise, and passengers still say tickets vanish in minutes.** The official Indian modernisation targets 1.5 lakh bookings/min and fixes none of our table in §2. Our load test demonstrates that at any capacity.

**"Could you copy China?"**
> Not their payment path. They auto-debit up to 20 minutes before departure; RBI requires 24 hours' pre-debit notice. Arithmetically impossible. We took their waitlist idea, and the current prototype settles through a **pre-funded internal RailwayCoins wallet**: the user tops up before the window, receives a signed spend token, and the booking path captures that hold asynchronously after the berth commit.

**"Isn't in-memory unsafe?"**
> The whole national inventory is ~3 GB. Durability is a write-ahead log plus replication — how databases do it too; we removed a network hop and a lock manager. Per-train single-writer sharding isn't our invention, it's what CONCERT has done since 1994.

**"Aadhaar OTP has been mandatory since July 2025 — hasn't Railways already fixed this?"**
> It fixed half of it, and the half it fixed genuinely worked — 3.03 crore fake IDs deactivated, availability up ~65% on the 322 trains where OTP is live. But **Aadhaar proves *who* is booking, never *how*.** Verified accounts are traded on Telegram at ₹300–400; attackers swap the registered mobile so the OTP reaches them; it covers only 322 of thousands of reserved trains; and it gates the final commit while search and staging stay wide open — which is why ~70% of traffic was still automated in Oct–Dec 2025, *after* the mandate.
>
> **And the argument that survives even a perfect rollout:** assume no stolen accounts, no rented IDs, one real human per account. **A verified person running a script still beats a verified person clicking a mouse.** Proving your identity doesn't make you faster. Aadhaar closed the fake-identity door; only changing the allocation model closes the speed door. **We complete their work rather than duplicate it.** Full taxonomy in `docs/01-research-dossier.md` §2.7.

**"Are bots even against the rules? Aren't you solving a non-problem?"**
> They're prohibited three ways. IRCTC's T&C ban automation and scripting software outright. **Railways Act 1989 s.143** carries up to 3 years' imprisonment or ₹10,000 fine for unauthorised procurement and supply of tickets. And in **January 2025 the Supreme Court** (*Inspector, RPF Kottayam v. Mathew K Cherian*, 2025 INSC 51) held s.143 is **technology-neutral** and applies to e-tickets and to software used to bypass IRCTC restrictions. The precise line: booking to *sell on* is criminal; booking for yourself with a personal script isn't s.143, but still loses you the account. Railways blocked **60.43 billion bot requests in six months** — it is emphatically not a non-problem.

**"Isn't simulating bots itself unethical?"**
> We simulate attackers against **our own system only** — never production IRCTC. That's how any mitigation gets validated. We're building the defence, not the weapon.

**"What's genuinely new?"**
> Two things. Making leg-overlap violations *inexpressible* rather than tested-for. And fragmentation-aware berth packing — nobody treats berth *selection* as an optimisation, and it's worth real capacity on the same physical train.

---

## 13. JMeter test plan

The suite **is** the evidence. Build it early.

| # | Scenario | Setup | Assertion |
|---|---|---|---|
| **T1** | Oversell soak | 5,000 threads, random O–D pairs, both modes | Overlap violations: legacy `>0`, ours **`==0`** |
| **T2** | Tatkal stampede | 10,000 threads, 1s ramp | Peak req/s, error rate, p99 |
| **T3** | Randomised queue | Same load, revamp mode | Win-rate uncorrelated with arrival time |
| **T4** | Bot fairness | 100 bots × 50 pre-staged sessions vs 5,000 humans | Bot win-rate: legacy ≫ share, ours ≈ share |
| **T5** | Station fairness | Skewed demand across boarding points | **Jain index ~0.3 → ~0.95** |
| **T6** | Slow gateway | 2–5s payment latency at peak | Legacy: lost bookings + orphan debits. Ours: **0** |
| **T7** | Packing efficiency | Realistic O–D mix, cycle three strategies | best-fit > first-fit > random |
| **T8** | **Capacity regression gate** | Fair mode vs FCFS baseline | **`tickets_sold(fair) >= tickets_sold(FCFS)`** — build-breaker |

**Rig discipline:** fixed seed for reproducibility; JMeter on a separate machine; record client-side numbers. Judges will ask.

> ### ⚠️ Hard rule: never point JMeter at irctc.co.in
>
> **Every load test runs against our own mock system. Production IRCTC is never touched.**
>
> Pointing a load generator at real IRCTC would breach their Terms & Conditions, sit in IT Act / CERT-In territory, and be pointless anyway — with 60 billion bot requests blocked in six months we would simply be classified as one more attacking source.
>
> **Say this out loud in the demo:** *"every number here comes from our own system; we never touched production IRCTC."* It costs nothing and judges notice.
>
> The framing: **we are not building a bot, we are building the defence against one.** Simulating an attacker against your own system is standard security engineering — it is how you prove a mitigation works.

---

## 14. Demo script (8 minutes)

| Time | Beat |
|---|---|
| 0:00 | **The problem in one line.** A berth is a hotel room, legs are nights. Show the 2006 CAG double-allotment — two real passengers, one berth |
| 1:00 | **T1 on legacy.** Oversells tick up live |
| 2:00 | **Same load, our core.** Zero. Explain the bitmask — impossible, not unlikely |
| 3:00 | **T4.** Bot win-rate collapses to fair share. "We didn't outrun the bots. We removed the race" |
| 4:00 | **T5 + Jain index.** 0.3 → 0.95. Fair across stations, not just people |
| 5:00 | **T7 + visualiser.** Berth calendars filling. "**+X% more passengers, same train, no new coaches**" |
| 6:00 | **T8.** "And it cost us nothing — here's the capacity gate" |
| 6:45 | **The SEBI argument.** Random allocation is already how India does this |
| 7:15 | **Scope honesty + the policy blockers.** Close on what shipping would need |

**Lead with the failure, not the architecture.** Judges remember the oversell counter climbing, then sitting at zero.

---

## 15. Open decisions

| # | Decision | Owner | Blocks |
|---|---|---|---|
| 1 | **Layer 1 (IRCTC) only, or Layer 1 + 2 (CRIS)?** | Us / CRIS | Everything below §7 of the HLD |
| 2 | **Is non-FCFS permissible?** | Railway Board | §3 layer 1 — though randomised queue is a far smaller ask than a lottery |
| 3 | Commit before settlement — acceptable non-payment risk? | Finance | §4 KORAIL row |
| 4 | **Real peak traffic profile and bot fraction** | **Us — measure now** | All sizing |
| 5 | Actual quota tables per train/class | CRIS | Allocation core |
| 6 | Aadhaar storage and audit model | Compliance | §10 |
| 7 | ~~Fargate Spot for allocator tasks~~ — **decided: on-demand during windows** (§7.5) | Us | ✅ closed |
| 8 | DynamoDB capacity mode and `WarmThroughput` setting for the window | Us | throttling at T+0 |

Items 1, 2 and 4 are blocking. **Item 4 is ours — start measuring immediately.** Every public capacity figure is a press release and they contradict each other (7,200 / 25,000 / 30,000 / 32,000 bookings per minute all appear in official-ish sources).
