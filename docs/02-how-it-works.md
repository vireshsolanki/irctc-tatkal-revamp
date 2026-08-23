# How Tatkal Booking Actually Works

**Companion to:** `01-research-dossier.md` (sources and confidence tags)
**Purpose:** mechanical walkthrough of the existing system, from static configuration to chart preparation, so the revamp targets the right problems.

Confidence tags carry over: `[A]` primary source, `[B]` corroborated secondary, `[C]` community/inferred.

---

## The one-paragraph version

A train's seats are not a pile of inventory you count down from. Each physical berth is more like a hotel room booked by the night, where "nights" are the legs between consecutive stations. The same berth is deliberately sold to several passengers whose journeys don't overlap. Tatkal takes a slice of those berths, holds it back until 10:00 or 11:00 the day before departure, and then releases the entire national supply at one instant. Almost everything users hate about Tatkal follows from those two facts: the inventory is interval-shaped, and the demand is a deliberately manufactured stampede.

---

## 1. The static layer — what exists before anyone books

Nothing that can be precomputed is computed at booking time. Per train, the system holds `[A]`:

| Artefact | Contents |
|---|---|
| **Train profile** | Coach composition, berths per coach, per class |
| **Intermediate Station File (ISF)** | Ordered stop list — this is what defines the legs |
| **Fare table / fare dump** | Station codes, via points, distances, per-class fare |
| **Quota table** | How berths in each class are carved into `GN`, `CK` (Tatkal), `LD`, `SS`, `HP`, `PQ`, `RL`, `DF` … |

Two things worth noting.

**The quota table is the answer to "how is quota allocated per station."** It is a static configuration row authored by zonal commercial staff — not an algorithm that runs at booking time. There is no optimiser deciding that Ranchi gets six berths. Someone typed it into the train profile.

**This layer has historically been wrong in ways that hurt passengers.** The CAG audit found a train profile declaring 70 seats in a coach that physically had 67, and a train running with 8 sleeper coaches configured as 4 in the down direction — so the system sold berths that did not exist, and refused to sell berths that did `[A]`. Configuration correctness is a first-class reliability concern here, not an afterthought.

---

## 2. The inventory structure

This is the core model. Everything else is commentary.

Take a train with five stops. That's four legs:

```
NDLS ──leg1── CNB ──leg2── ALD ──leg3── MGS ──leg4── PNBE
```

Every physical berth carries an occupancy vector over those legs:

```
                 leg1   leg2   leg3   leg4
  berth 25   [     0  |   1  |   1  |   0    ]   ← CNB→MGS passenger holds legs 2,3
  berth 26   [     1  |   1  |   1  |   1    ]   ← NDLS→PNBE, full run
  berth 27   [     0  |   0  |   0  |   0    ]   ← free
```

### The hotel analogy

A berth is a hotel room. A leg is a night. Booking NDLS→ALD is booking nights 1 and 2. The same room is happily let to a different guest on nights 3 and 4. The only rule is that no two guests occupy the room on the same night.

That single analogy explains almost every counter-intuitive Tatkal behaviour.

### Three consequences

**Availability is a minimum across legs, not a count.** "How many berths NDLS→ALD?" means "how many berths are free on leg1 AND leg2." In the diagram above, berth 25 fails, 26 fails, 27 passes — availability is 1. But for MGS→PNBE, only leg4 matters, so berth 25 also passes — availability is 2. The same train, the same instant, different answers. **When a user sees seats for a short hop and zero for the full run, that is correct behaviour, not a caching bug.**

**The same berth is sold many times, on purpose.** IRCTC states this outright `[A]`: Tatkal tickets are issued *"for actual distance of travel, instead of end-to-end"* and *"the same Tatkal berth/seat may be booked in multiple legs till preparation of charts."* A 72-berth coach carries well over 72 Tatkal passengers across a long route.

**The one invariant: for any berth, no two bookings may overlap on any leg.** This is the whole correctness requirement, and it is exactly what the CAG caught failing.

### The documented failure

Train 8624, 23 July 2006 `[A]`:

```
  Bokaro Steel City ─────────────────► Patna     berths 25, 28, 44 (S6)
              Ranchi ─────────────────► Patna     berths 25, 28, 44 (S6)   ← same berths
```

Two different boarding points, drawing on different quota buckets, whose journey legs overlapped — and the engine allotted the same physical berths. Passengers boarded and found strangers in their bunks.

The CAG also documented advance bookings colliding with post-chart current bookings on the same berth (train 2307, 27 Dec 2005, S1 berth 9), and recorded the requirement plainly: *"the activity of allotment of berths to passengers should be a zero error process."*

### Design implication

Represent the berth as a bitmask and make the overlap check **the allocation primitive itself**, not a validator layered on top:

```
  allocatable  ⟺  (occupancy & request_mask) == 0
  commit       ⟶  atomic OR of request_mask into occupancy
```

Almost every train has fewer than 64 legs, so occupancy is one 64-bit word per berth and allocate-if-free is a single compare-and-swap. Double-allocation stops being a bug you test for and becomes a state you cannot express. Availability then falls out as a popcount over a column — cheap enough to serve from a read replica, which matters given the ~27:1 enquiry-to-booking ratio in CRIS's own modernisation targets `[B]`.

---

## 3. The timeline of a Tatkal day

```
 T-60d  08:00   General quota opens (ARP = 60 days, cut from 120 on 01.11.2024)   [A]
          ⋮
        23:45  ─┐  nightly rollover batch — booking closed ~35 min                 [B]
        00:20  ─┘
 T-1d   10:00   ██ TATKAL OPENS — AC classes (2A/3A/CC/EC/3E)                      [A]
 T-1d   11:00   ██ TATKAL OPENS — non-AC (SL/FC/2S)                                [A]
        11:30   agent embargo lifts (agents blocked for first 30 min)              [B]
 T-8h           FIRST CHART — WL cancelled + refunded, RAC promotes                [B]
 T-30m          SECOND CHART                                                       [B]
 T-0            departure
```

Railways cut the ARP from 120 to 60 days because 21% of bookings in the 61–120 day band were cancelled and 5% were no-shows `[A]`.

The first chart moved from 4 hours to 8 hours before departure in July 2025, with later reporting suggesting a further shift to 10 hours `[B]`. The second chart remains 30 minutes before departure `[B]`.

**The window is reckoned from the train's originating station, not your boarding station** `[A]`. If a train leaves NDLS on the 2nd and reaches MGS on the 3rd, a passenger boarding at MGS still books at 10:00 on the 1st.

> **The thundering herd is a design decision, not an emergent property.** Every person who wants a scarce berth on any train in the country is pointed at one instant, per class. Nothing in the quota model spreads load.

---

## 4. Life of one request at 10:00:00.000

### Phase 0 — before the window

User logged in, Aadhaar-verified (mandatory since July 2025 `[B]`), passengers pre-saved in the Master List, journey form filled and parked on the review page.

This is the legitimate optimisation. It is also precisely what tout software does — except with pre-staged form payloads across dozens of parallel authenticated sessions and CAPTCHA bypass `[B]`. Same preparation, industrialised. **The honest user and the bot run the same playbook; the bot just runs 50 of them.**

### Phase 1 — the front door

Session, auth, CAPTCHA, and now Aadhaar OTP.

> **This put UIDAI and an SMS gateway into the critical path at exactly 10:00:00.** A bot problem was traded for a third-party latency-and-rate-limit problem at peak. Model this explicitly before anything else — the fix is to pre-issue a short-lived signed booking token *before* the window opens, so the stampede never reaches UIDAI.

### Phase 2 — availability read

Served from cache, necessarily stale. At T+0 it is stale by a margin larger than the entire quota. "It showed available, then said not available" is the read path faithfully reporting a moment that has passed.

### Phase 3 — routing

The request goes to the data centre that **owns that train** `[B]`. Five sites, internally coded `D`/`B`/`C`/`M`/`S` `[A]`, each holding the database for trains of the zones beneath it.

> **The most important architectural fact in the system:** inventory is partitioned by train, one authoritative writer per train, and the booking completes locally. No distributed lock, no cross-site consensus in the hot path. **The partition *is* the concurrency control.** It is how a C and FORTRAN program from 1994, over 2 Mbps leased lines, did this at all — and it is the one thing a revamp should preserve rather than replace.

### Phase 4 — allocation

Contention is not on "the train." It is on the tuple `(train, date, class, quota)`. Every Tatkal sleeper request for one train on one date serialises against roughly 100 berths. Ten thousand requests, a hundred winners.

> **Which reframes the problem entirely: at T+0 the system's main job is to say *no*, quickly, ninety-nine times out of a hundred.** Most designs optimise the happy path. Here the rejection path *is* the hot path, and it should be answerable without ever touching the authoritative structure.

### Phase 5 — soft reserve, then payment

The berth is blocked and the user is sent to the payment gateway, with a session limit reported at roughly **3 minutes** `[B]`. If authorisation doesn't return in time, the block is released, the transaction fails, **no PNR is generated** — and the money may have been debited anyway, refunded 3–7 working days later.

```
   allocate ──► HOLD BERTH ──► [ payment gateway, 3rd party, ~3 min ] ──► commit
                    ▲                                             │
                    └──────── timeout: release berth ─────────────┘
                                money possibly already debited
```

> **The scarcest resource in the system is held hostage to the latency of its least controllable dependency, at the exact moment that dependency is most loaded.** This generates two distinct failure classes: the released-berth race, and debited-without-ticket — which is not a payments bug but an exactly-once delivery failure. Committing inventory against a verified identity and settling payment asynchronously, with a compensating cancellation on failure, eliminates both.

---

## 5. The losing paths

No berth satisfying the leg mask does not mean rejection — it means placement in a structure.

**RAC** (Reservation Against Cancellation) — two passengers share one side-lower berth in seating mode. A real, boardable ticket.

**Waitlist** — no berth, a position in a queue against a specific quota. Station partitioning bites here `[B]`:

| List | Draws on | Clears |
|---|---|---|
| **GNWL** | Cancellations near the originating station — the largest pool | Well |
| **RLWL** | Only cancellations on that same segment | Poorly |
| **PQWL** | A pool shared across several small intermediate stations | Poorly |
| **TQWL** | Tatkal cancellations | Almost never |

### TQWL is structurally broken, not merely unlucky

Confirmed Tatkal tickets are **non-refundable** `[A]`. So Tatkal holders don't cancel. So there are no cancellations. So the Tatkal waitlist has nothing to feed on.

**The policy meant to deter speculative booking also destroyed the recycling mechanism.** These are the same decision viewed from two sides.

### A second, separate leak

At final chart preparation the CAG found that all vacant berths were released to clear waitlists **except berths earmarked for Tatkal**, which flew empty while waitlisted passengers were turned away `[A]`.

Whether this persists is unverified — but it is specific and cheap to test against the live system, and it is directly visible to users. Worth checking early.

---

## 6. Charting — the freeze

At first chart the occupancy bitmap freezes. Remaining waitlist is cancelled and refunded, RAC promotes into vacated berths, the chart goes to the TTE.

Post-chart, **current booking** opens as a *second write path against the same berths*.

That seam is exactly where the CAG found advance and current-day bookings colliding `[A]`. Every system-design write-up on this topic ignores post-chart booking entirely — and it is where real bugs live.

---

## 7. Where it actually breaks

The failures cluster at **seams** — boundaries where one serialisation domain hands off to another.

| Seam | Failure | Evidence |
|---|---|---|
| Boarding point A vs B, overlapping legs | Same-berth double allotment | `[A]` CAG 1.8.9 |
| Advance booking vs post-chart current booking | Same-berth double allotment | `[A]` CAG 1.8.9 |
| IRCTC soft-lock vs payment gateway latency | Released berth; debited, no PNR | `[B]` |
| Tatkal quota vs charting-time release | Berths fly empty | `[A]` CAG 1.8.5.1 |
| Read cache vs authoritative inventory | Phantom availability | `[C]` |
| Identity check vs booking window | UIDAI/SMS in the hot path | `[B]` |

> **Not one of these is a throughput problem.** They are all boundary-drawing problems — the serialisation domain was drawn in the wrong place.
>
> This matters because the instinct when users are furious is to add capacity, and capacity is not what is failing. The 2026 modernisation targets 1.5 lakh bookings/min against today's ~32,000 `[B]`. **That will not fix a single row in the table above.**

---

## 8. What this implies for the revamp

1. **Keep per-train single-writer partitioning.** It is correct, it is proven, and distributed locks would be a regression.
2. **Make the leg-overlap invariant structural** — bitmask plus compare-and-swap, not a validation step.
3. **Split the read and write paths properly.** ~27:1 read:write. Availability is a projection; allocation is a serialisation domain. One architecture cannot serve both.
4. **Optimise the rejection path**, because it is 99% of traffic at T+0.
5. **Get payment out of the lock.** Commit inventory against identity; settle asynchronously; compensate on failure; idempotency keys end to end.
6. **Move identity verification before the window**, not into it.
7. **Treat post-chart current booking as a first-class write path**, sharing the same allocation primitive.
8. **Accept that FCFS cannot be made fair against bots** — that is a model change, not an optimisation (see `03-hld.md`).
