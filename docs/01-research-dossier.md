# IRCTC / Tatkal — Research Dossier

**Purpose:** ground-truth reference for revamping the Tatkal booking module.
**Compiled:** 2026-08-22
**Scope:** how Indian Railways' reservation system actually works (as far as it is publicly documented), how Tatkal quota is defined and allocated, where the concurrency problems really live, and how comparable systems in other countries solve the same problem.

---

## 0. How to read this document

Indian Railways has never published the reservation engine's design. So every claim below carries a confidence tag. **Do not design against a `[C]` claim without validating it first.**

| Tag | Meaning |
|---|---|
| `[A]` | **Primary source.** Official Railways/CRIS/IRCTC/CAG document. Treat as fact. |
| `[B]` | **Corroborated secondary.** Reported consistently across independent, credible sources. Safe working assumption. |
| `[C]` | **Community/inferred.** Blog posts, system-design write-ups, forum knowledge. Plausible, unverified. Flag before relying on it. |

A hard warning up front: most of the "IRCTC system design" content on Medium, dev.to and YouTube is **system-design-interview fan fiction**. It describes what a sensible engineer *would* build, then presents it as what IRCTC *did* build. Gaurav Sen, who spent months researching this, states plainly that the seat-booking algorithm "isn't mentioned in any white paper or tender" he could find `[B]`. Everything in Section 3 of those blogs (Redis locks, Kafka queues, microservices) is aspiration, not documentation.

---

## 1. The actual system landscape

### 1.1 Who owns what

This is the single most important thing to get right before you plan any work, because it determines what you are even able to change.

```
   Passenger
       |
       +-- irctc.co.in / Rail Connect app  ──┐
       +-- Authorised agent (B2B API)        ├──►  IRCTC (NGeT)   ── e-ticketing / payments / user identity
       +-- PRS counter (6,900+ windows)  ────┤                          |
       +-- Enquiry channels (NTES, 139)  ────┘                          | (the real inventory call)
                                                                       v
                                                         CRIS  ──  PRS / CONCERT
                                                         (seat & berth inventory, quotas,
                                                          PNR, charting, fares — the system of record)
```

- **CRIS** (Centre for Railway Information Systems), an autonomous body under the Ministry of Railways, develops and runs the PRS `[A]`.
- **IRCTC is a wrapper / aggregator on top of the Railways booking system** — it owns the internet channel, payments and user accounts, **not the seat inventory** `[B]`.

> **Design consequence:** you cannot "fix Tatkal" purely in the IRCTC layer. Quota definition, seat allocation and the confirm/waitlist decision all live in PRS/CONCERT. An IRCTC-side revamp can only fix admission control, identity, fairness of *access*, and the payment path. Decide explicitly which side of that line your work sits on — see Section 6, Q1.

### 1.2 Lineage and technology

| Era | System | Detail |
|---|---|---|
| 1985 | **IMPRESS** | Pilot 15 Nov 1985, Northern Railway (New Delhi), built by Indian Railways with CMC Ltd. Ran on VAX-11/750 under VMS, written in FORTRAN. Single-location reservation only. `[A]` `[B]` |
| 1987 | IMPRESS rollout | Extended to Mumbai, Chennai, Kolkata, Secunderabad `[A]` |
| 1994 | **CONCERT** | Country-wide Network for Computerised Enhanced Reservation and Ticketing. Written by CRIS primarily in **C**, also **FORTRAN**. First deployed Secunderabad, Sept 1994. `[A]` |
| 1999 | Single image | Inter-networking of the five PRS nodes completed **April 1999** — "anywhere to anywhere" booking. `[A]` |
| 2002 | IRCTC internet ticketing | Online channel opens on top of PRS |
| 2014 | **NGeT** | Next Generation e-Ticketing, 28 Apr 2014. Capacity **2,000 → 7,200 tickets/min** at launch. `[A]` (PIB) |
| 2026 | **PRS modernisation** | Cloud-native, microservices rewrite. Phased train-by-train migration reported starting Aug 2026. `[B]` |

### 1.3 Topology — the part that matters most for your redesign

`[A]` (CAG audit + CRIS):

- **Five PRS sites**: Delhi, Mumbai, Kolkata, Chennai, Secunderabad. CRIS's current public page lists four data centres (Delhi, Mumbai, Kolkata, Chennai); the audit and community sources treat **Secunderabad as the fifth / DR site**.
- Internally these are addressed as **site privilege codes `D` (Delhi), `B` (Mumbai), `C` (Kolkata), `M` (Chennai), `S` (Secunderabad)** `[A]`. This is a genuine internal identifier, straight out of the audit.
- **3-tier client-server, distributed database process environment** `[A]`.
- Historically interconnected over **2 Mbps leased BSNL lines** (with 2x redundancy on some legs) `[A]`.
- **Each data centre hosts the database for the trains belonging to the railway zones under it** `[A]`.

> **This is the architectural crux.** Inventory is **partitioned by train, and each train has exactly one owning site.** A booking request is routed to the owning node and **completed locally** `[B]`. There is no global distributed lock and no cross-site consensus in the hot path — the partition *is* the concurrency strategy. Every berth has exactly one authoritative writer.
>
> If you take one design lesson from the legacy system, take this one. It is why a 1994 C program on leased lines could do something people now reach for Redis and Kafka to achieve. Single-writer-per-train sharding is the correct primitive, and any revamp should preserve it rather than replace it with a distributed lock.

### 1.4 Published capacity numbers — and why they disagree

| Figure | Source | Note |
|---|---|---|
| 7,200 tickets/min | PIB, 2014 `[A]` | NGeT at launch (up from 2,000) |
| 25,000+ bookings/min | CRIS PRS page `[A]` | Current, PRS-wide |
| 30,000+ bookings/min | Secondary `[B]` | Commonly quoted for NGeT |
| 32,000 bookings/min | 2026 reporting `[B]` | Current baseline cited for the modernisation |
| **1.25–1.5 lakh bookings/min** | CRIS modernisation `[B]` | Target for the new platform |
| 40 lakh enquiries/min | CRIS modernisation `[B]` | Target; note enquiry:booking ratio |

Also from CRIS `[A]`: **20.5 lakh passengers/day**, **5+ lakh concurrent users**, 5.72 crore registered accounts, 6,900+ counters, 73% cashless, ~₹125 crore/day.

> **Read the enquiry:booking ratio.** The target is 1.5 lakh bookings/min against 40 lakh enquiries/min — roughly **27:1 reads to writes**. That ratio is the whole design brief. Your write path is small and must be perfect; your read path is enormous and can be stale. Availability display is a *cache* problem; berth allocation is a *serialisation* problem. Do not let one architecture try to serve both.

### 1.5 Maintenance window

Booking is closed **23:45–00:20** daily (~35 min) for the day-rollover batch `[B]`. Relevant if you plan a zero-downtime design — the incumbent does not have one.

---

## 2. Concurrency: what is documented vs. what is guessed

### 2.1 What is documented `[A]`

The CAG's 2007 audit (Report No. 11 of 2007, Railways) is the **only rigorous public technical audit** of this system, and it documents real concurrency defects:

> **"Allotment of same berths to different passengers"** (Para 1.8.9) — *"Multiple instances were observed where same berths were improperly booked to different passengers by the system."*

The audit's examples are worth reading closely because one of them is **exactly the multi-station problem you asked about**:

- Train 7054, 27 Jan 2006, coach AS2 berth 50 — allotted to different passengers.
- Train 8004, 26 Jun 2006, coach S4 berth 19 — allotted to different passengers.
- **Train 8624, 23 Jul 2006: berths 25, 28, 44 in coach S6 booked Bokaro Steel City → Patna. Two other tickets booked on the same train, same date, Ranchi → Patna, and "the system improperly allotted the same berths."**
- Advance-reservation bookings and current-day (post-charting) bookings colliding on the same berth (e.g. train 2307, 27 Dec 2005, S1 berth 9).

The audit's verdict: *"the activity of allotment of berths to passengers should be a zero error process."*

> **Interpretation.** The Bokaro/Ranchi case is a **segment-overlap violation**, not a simple lost update. Bokaro and Ranchi are different boarding points feeding the same destination, drawing on different quota buckets, and the engine failed to detect that their journey legs overlapped on the same physical berth. This is the exact class of bug your revamp must make structurally impossible. See Section 3.2.

Also documented `[A]`: the **advance vs. current-day booking collision** — two different code paths writing the same berth with inadequate mutual exclusion. Any revamp that keeps separate paths for "normal booking" and "post-chart current booking" inherits this bug.

### 2.2 What is NOT documented

**There is no public description of the locking strategy, isolation level, or allocation algorithm.** Not in white papers, not in tenders `[B]`.

Treat all of the following as `[C]` — plausible engineering, zero evidence:

- Pessimistic row locks on a seat/segment mapping table (the most-repeated blog claim)
- Redis-based distributed locks, Kafka queues, token buckets
- Virtual waiting rooms with admission tokens
- Optimistic concurrency with retry

What we *can* infer with reasonable confidence from `[A]` facts: given per-train partitioning to a single owning node, and a 1990s C/FORTRAN OLTP codebase, the engine almost certainly serialises per train/class/date on the owning node — a **single-writer queue per inventory partition** rather than fine-grained locking. This is consistent with both the observed throughput and the observed failure mode (races appearing precisely at the seams — cross-quota, cross-boarding-point, and advance-vs-current-day — where the serialisation domain was drawn incorrectly).

### 2.3 The IRCTC-layer concurrency problem (separate, and probably your real target)

Distinct from PRS berth allocation, the **IRCTC channel** has its own well-known failure mode `[B]`:

- A berth is **soft-locked while the user completes payment**, reportedly with a **~3-minute session limit**.
- If the payment gateway's authorisation response exceeds that window, **the lock is released and the berth returns to the pool**, the transaction is marked failed, and **no PNR is generated**.
- Money may still be debited → auto-refund in 3–7 working days.

> **This is the single largest source of user fury, and it is architecturally fixable.** At 10:00:00 the payment gateway is the slowest, least controllable dependency in the chain, and you are holding scarce inventory hostage to its latency. The fix direction is well understood: **decouple inventory commit from payment settlement.** Allocate and commit the berth against an authenticated identity, then settle payment asynchronously with a compensating cancellation on failure — rather than holding a lock across a third-party network call. That single change removes both the timeout-release race and the debited-but-no-PNR class of incident.
>
> It also requires **strict idempotency keys** end-to-end. "Money deducted, no ticket" is an exactly-once-delivery failure, not a payments failure.

### 2.4 The adversarial load — this is not organic traffic

You cannot design Tatkal admission control without modelling bots, because **most of the 10:00:00 spike is not human** `[B]`.

Documented from CBI/RPF enforcement reporting `[B]`:

- Illegal booking software: **ANMS**, **Red Mirchi**, **Neo**, **Real Mango**, and others.
- Mechanics: **pre-filled passenger details staged before the window opens**, **CAPTCHA bypass**, **parallel login with many user IDs**, one-click mass submission. Servers hosted **outside India** to frustrate takedown.
- Scale: reporting cites **~25,000 operators** in a structured hierarchy — touts → sellers → panel developers → technical/financial admins. **100+ arrests** in nationwide raids.

Korea gives the cleanest quantitative picture of the trend `[B]`: KORAIL/SR blocked **81 macro cases in 2020** and **549,032 in Jan–Aug 2025**. A four-order-of-magnitude increase in five years.

**Indian Railways' own enforcement figures, July–December 2025** `[B]` — the single strongest evidence in this dossier:

| Metric | Value |
|---|---|
| Suspicious user IDs deactivated | **3.03 crore** (~30 million) |
| Accounts pushed to revalidation | 4.86 crore |
| Suspicious email domains blocked | 12,819 |
| **Malicious bot requests blocked (6 months)** | **60.43 billion** |

Monthly share of *all* inbound traffic that was automated:

```
  Oct 2025    17.00 bn of 24.04 bn requests   ≈ 71% bots
  Nov 2025    14.03 bn of 20.07 bn            ≈ 70% bots
  Dec 2025     7.25 bn of 14.28 bn            ≈ 51% bots
```

> **Roughly seven in ten requests hitting IRCTC are automated** — Railways' own published figure. It corroborates the USENIX Security 2024 finding that **83.4% of global entertainment-site traffic is automation**, and settles any argument about whether bots are a marginal concern.

Evidence the identity layer is working: Aadhaar OTP is live on **322 trains**, with Railways reporting **confirmed Tatkal availability time up ~65%** where operational `[B]`.

> **Design consequence:** the bot is *better* at FCFS than the human. Every millisecond you shave off the honest user's path, the bot also gains — and it started with pre-filled forms and 50 parallel sessions. **You cannot win a fairness fight inside a first-come-first-served model.** This is the strongest argument for changing the allocation model itself, not just optimising it (Section 5.3).

### 2.5 Is automated booking actually prohibited? — yes, three ways `[A]` `[B]`

Worth settling, because the whole fairness thesis rests on bots being illegitimate rather than merely inconvenient.

1. **IRCTC Terms & Conditions** `[A]` — automation and scripting software are prohibited outright; IRCTC reserves the right to deactivate accounts found using them. Broad enough that browser autofill extensions have triggered suspensions.
2. **Railways Act 1989, s.143** `[A]` — unauthorised carrying on of the business of procuring and supplying railway tickets: **up to 3 years' imprisonment or ₹10,000 fine, or both**; statutory minimum one month or ₹5,000 absent special reasons; tickets forfeited; abetment carries the same punishment.
3. **Supreme Court, January 2025** — *Inspector, Railway Protection Force, Kottayam v. Mathew K Cherian*, **2025 INSC 51** `[A]`. Held that s.143 is **technology-neutral** and applies to e-tickets and to software used to bypass IRCTC restrictions.

> **The precise line the Court drew:** s.143 criminalises carrying on the *business* of procuring and supplying — i.e. booking in order to sell on. Booking for yourself or family on your own ID is lawful. So a tout running Real Mango commits a criminal offence; an individual running a personal autofill script is not caught by s.143 but still breaches the T&C and loses the account.
>
> **Consequence for any load testing we do:** simulated bot traffic must run **only against our own systems, never against irctc.co.in.** Load-testing production would breach the T&C, sit in IT Act / CERT-In territory, and be futile against a defence already blocking 60 billion requests.

### 2.6 Current countermeasures `[A]` `[B]`

Rolled out 2025:

- **1 July 2025** — Tatkal booking on IRCTC restricted to **Aadhaar-verified accounts** `[B]`
- **15 July 2025** — **Aadhaar-based OTP authentication** mandatory for online Tatkal, extended to PRS counters and authorised agents `[B]`
- **Agent embargo** — authorised agents blocked from opening-day Tatkal for the **first 30 minutes** of the window (e.g. non-AC 11:00–11:30) `[B]`
- **Oct 2025** — general (non-Tatkal) online booking also restricted to Aadhaar-verified users for the **first 15 minutes** `[B]`

> **Note the new hot-path dependency.** Aadhaar OTP puts **UIDAI in the critical path at exactly 10:00:00**, along with an SMS gateway. You have traded a bot problem for a third-party-latency-and-rate-limit problem at peak. If you are doing infra work, **model UIDAI throughput and failure modes explicitly** — pre-authenticate and issue a short-lived booking token *before* the window opens rather than calling UIDAI during the stampede.

### 2.7 Why Aadhaar OTP has not stopped bots — the bypass taxonomy `[B]`

The obvious objection to this whole project: *"Aadhaar OTP has been mandatory since July 2025 — isn't the bot problem solved?"*

It is not, and the reason is structural rather than a matter of enforcement effort.

> **Aadhaar OTP proves *who* is booking. It says nothing about *how* they are booking.**
> Identity and automation are orthogonal problems. The mandate only addresses the first.

#### The five documented bypasses

**1. Account takeover — and the OTP follows the attacker** `[B]`
Credential stuffing against reused passwords, weak password policy and absent 2FA. Attackers then **change the registered mobile number and email**, so the Aadhaar OTP is delivered to *their* handset. The account remains genuinely Aadhaar-verified; only the operator changed. It simultaneously locks the real owner out of password reset and exposes their IRCTC e-wallet.

**2. An open market in verified accounts** `[B]`
Aadhaar-linked IRCTC IDs sell on Telegram and WhatsApp for **₹300–400 each**, across **40+ identified groups**, with sites offering verified IDs in bulk. Breached accounts are mined for profile data to confirm Aadhaar-verified status — **the mandate made verified accounts the premium product.**

**3. The autofill tooling persists** `[B]`
Software named **"Ocean"** plus browser extensions still autofill credentials, passenger details and payment fields, and bypass CAPTCHA. Updates are announced routinely on the selling channels.

**4. Scope — only 322 trains** `[B]`
As of December 2025, Aadhaar OTP for online Tatkal covers **322 trains** (211 at PRS counters as of 4 December), rolled out in phases. India operates thousands of trains with reserved accommodation. **On most of them there is no OTP gate at all.**

**5. OTP gates the commit, not the traffic** `[B]`
Search, availability polling and form staging are ungated and still run at machine speed. Only the final booking step is authenticated.

> Point 5 resolves the apparent contradiction in §2.4. Railways reports **~70% of inbound traffic was automated in Oct–Dec 2025 — after the mandate.** Both facts hold: OTP does gate the last step, and bots still generate the overwhelming majority of requests hitting everything before it.

#### What the mandate does and does not stop

| Attack | Stopped by Aadhaar OTP? |
|---|---|
| Fake / bulk account farming | ✅ **Yes** — 3.03 crore IDs deactivated |
| Automation on a genuinely owned verified account | ❌ No |
| Stolen accounts with the mobile number swapped | ❌ No — OTP reaches the thief |
| Rented or purchased verified accounts | ❌ No — ₹300–400 on Telegram |
| Any train outside the 322 | ❌ No |
| Pre-commit traffic (search, availability, staging) | ❌ No |

The USENIX Security 2024 paper documents the identical adaptation in China `[A]`: real-name ticketing did not end the ecosystem, it **pushed it from scalper-owned bot farms to user-installed grabbing apps** running on the real user's device with their real credentials. Same mandate, same response.

#### The argument that survives the most generous assumption

> **Assume Aadhaar works perfectly** — no stolen accounts, no rented IDs, full rollout on every train, exactly one real verified human per account.
>
> **A verified person running a script still beats a verified person clicking a mouse.**
>
> Nothing about proving your identity makes you faster. While the rule is "fastest click wins," the fastest clicker wins — and that is a script, every time, operated by someone whose paperwork is entirely in order.

**Aadhaar closed the fake-identity door. It cannot close the speed door, because it was never a measure about speed.** Changing the allocation model — randomised queue position, §5 — is the only intervention that touches the race itself.

#### In fairness to the mandate

It worked for what it targeted, and dismissing it is both wrong and a credibility risk in any presentation:

- **3.03 crore** suspicious IDs deactivated, **4.86 crore** pushed to revalidation
- **12,819** suspicious email domains blocked
- **Akamai** bot mitigation deployed
- **Confirmed Tatkal availability time up ~65%** on the 322 trains where OTP is live

> The defensible position: **identity verification was necessary, and it worked. It is simply not sufficient, because it was never aimed at the race.** Our design completes it rather than duplicating it — Railways handles *who*, we handle *how fast*, and neither works alone.

---

## 3. Quota allocation — the real answer to your Q2 and Q3

This section addresses your two hardest questions. Read 3.1 and 3.2 together; they are the same mechanism viewed from two angles.

### 3.1 Tatkal's official rules `[A]` (IRCTC official FAQ PDF)

| Rule | Value |
|---|---|
| Classes | All except **First AC (1A)** and **Executive Class** — note the official charge table nonetheless lists an Executive rate, an internal inconsistency in IRCTC's own document |
| Window opens | **10:00** for AC (2A/3A/CC/EC/3E), **11:00** for non-AC (SL/FC/2S) |
| Advance period | **One day before departure, excluding date of journey, reckoned from the train's originating station** |
| Charges | 10% of basic fare (2S), **30% of basic fare (all other classes)**, subject to min/max |
| Min/Max | 2S ₹10/15 · SL ₹100/200 · CC ₹125/225 · 3A ₹300/400 · 2A ₹400/500 |
| Concessions | **None** |
| Combined with other quota | Ladies/General **cannot** be combined with Tatkal |
| Refund | **No refund on confirmed Tatkal cancellation** |
| Minimum distance | 2S 100 km · CC 250 km · SL 500 km `[B]` |

**The single most important line in the entire document** `[A]`:

> *"Tatkal tickets will be issued for **actual distance of travel, instead of end-to-end**, subject to the distance restriction applicable to the train. **The same Tatkal berth/seat may be booked in multiple legs till preparation of charts.**"*

### 3.2 What that line actually means — the leg/segment inventory model

This is the answer to *"how do users from different stations for the same source and destination get handled?"*

**Berth inventory is not a scalar count. It is a per-leg occupancy bitmap.**

A train with `N` stops has `N-1` legs. Every physical berth carries an occupancy vector over those legs:

```
Train 12345, Coach S6, Berth 25 — legs A→B→C→D→E

           A──B   B──C   C──D   D──E
berth 25 [   0  |   1  |   1  |   0   ]   <- sold to a B→D passenger

  A→C request  needs legs [A─B, B─C]  -> B─C occupied  -> REJECT this berth
  D→E request  needs leg  [D─E]       -> free          -> ACCEPT, resell same berth
```

Therefore:

- **Availability is not a number, it is a min over legs.** Availability for A→D = the count of berths free on *every* leg in `[A, D)`. This is why availability can read "12 available" for a short hop and "0" for the full run on the same train at the same instant.
- **The same berth is legitimately sold to multiple passengers** on non-overlapping legs — Railways states this explicitly for Tatkal `[A]`. It is a feature, not a bug: it is how a 72-berth coach carries far more than 72 Tatkal passengers.
- **The correctness invariant is: for any berth, no two bookings may overlap on any leg.** The Bokaro→Patna / Ranchi→Patna double-allotment in Section 2.1 is precisely a violation of this invariant — two boarding points whose legs overlapped, allotted the same berth `[A]`.
- **"Till preparation of charts"** `[A]` bounds the mutation window. Once the chart is prepared the bitmap freezes and post-chart (current) booking takes over — which is exactly the seam where the audit found advance-vs-current collisions.

> **Implementation guidance.** Model the berth as an interval-occupancy structure and make the overlap check part of the *allocation primitive*, not a validation layered on top. A berth is allocatable to `[s, d)` iff its occupancy bitmask AND the request mask is zero; commit with a single atomic OR. On a fixed leg count (`N ≤ 64` covers essentially every train) this is one 64-bit word per berth, and allocate-if-free becomes a single compare-and-swap. That gives you lock-free per-berth allocation and makes the CAG's zero-error requirement a structural property rather than a hope.
>
> This also makes availability computation a popcount over a column, cheap enough to serve the 27:1 read load from a replica.

### 3.3 How quota is allocated to stations — the answer to your Q3

**Blunt answer: it is not an algorithm. It is a configuration table, set administratively per train, per class, per zone — and the numbers are not published.**

`[A]` `[B]`: quotas are **prescribed by the Railway Board and zonal commercial departments**, defined in the train's profile alongside the coach composition. The CAG confirms train composition and en-route stations are configured as a **"train profile"** per train, with **Intermediate Station Files (ISFs)** and **Fare Tables** as static reference data `[A]`. It also documents **manual quotas** and **roadside quotas** as first-class concepts `[A]`.

The station-facing quota buckets:

| Quota | Code | Who it serves | Confirmation behaviour |
|---|---|---|---|
| General | `GN` | Boarding at/near **originating** station | **GNWL** — largest cancellation pool, best odds `[B]` |
| Pooled | `PQ` | **Intermediate→intermediate** journeys; **one shared pool for several small stations**, usually one per train route | **PQWL** — clears poorly; allocation shrinks as O–D distance grows `[B]` |
| Remote Location | `RL` | Specific **intermediate stations**, a *handful of berths each* | **RLWL** — only same-segment cancellations help; very low odds `[B]` |
| **Tatkal** | **`CK`** | See below | **TQWL** — worst odds of all `[B]` |
| Ladies / Sr. Citizen / Divyang / Defence / HO / Emergency | `LD`/`SS`/`HP`/`DF`/`HO` | Category-based, not station-based | — |

**Note the internal code for Tatkal is `CK`, not `TQ`** `[A]` — that is from the audit's description of PRS quota privileges (`GN`, `LD`, `CK`). Public-facing UIs say `TQ`/`CK` inconsistently; if you integrate with PRS, expect `CK`.

**Now, the specific Tatkal answer:**

Tatkal is **not partitioned per boarding station the way GNWL/PQWL/RLWL are.** The official rules place it at the **train + class level, released one day ahead reckoned from the train's originating station** `[A]`. There is no published per-station Tatkal sub-quota. Instead, Tatkal achieves its multi-station distribution through the **leg-resale mechanism in 3.2** — one pool, sold for actual distance, same berth reusable across non-overlapping legs `[A]`.

That is the honest, sourced answer. Two consequences worth internalising:

1. **Tatkal is a single contended pool, opened at a single instant, nationwide, per class.** That is a *deliberately constructed thundering herd*. Nothing about the quota model spreads the load — the 10:00/11:00 design concentrates it.
2. **Confirmed Tatkal is non-refundable** `[A]`, so Tatkal bookings almost never cancel, so **TQWL almost never clears** `[B]`. The audit separately found that **vacant Tatkal berths were not released to the waitlist at final charting** while all other vacant berths were `[A]` — under-utilising accommodation and, in the CAG's words, "depriving the needy passengers." Whether that has been fixed since 2007 is unverified, but it is a specific, checkable behaviour worth testing on the live system.

**Commonly cited sizing** (treat as `[C]` — repeated widely, no official circular located):
- ~10% of accommodation as a general rule of thumb; per-coach figures quoted as 2A: 4 berths/coach, 3A: 6, CC: 6, SL: 10%-or-one-coach-whichever-is-less. One widely shared breakdown for a 550-seat train gives Tatkal 50–55 seats.
- **Do not build against these numbers.** Get the real quota table from CRIS, or measure it empirically from availability APIs across many trains.

---

## 4. Why users are furious — ranked by fixability

| # | Problem | Evidence | Fixable in your layer? |
|---|---|---|---|
| 1 | Bots win the FCFS race with pre-staged forms and parallel sessions | `[B]` CBI/RPF | **No — not while FCFS is the model.** Needs allocation-model change |
| 2 | Berth lock released mid-payment; money debited, no PNR | `[B]` | **Yes.** Decouple commit from settlement + idempotency |
| 3 | Everything opens at one instant, per class, nationwide | `[A]` | **Yes, but policy-gated.** Stagger/lottery needs Railway Board approval |
| 4 | TQWL effectively never confirms | `[A]` `[B]` | Partly — driven by the no-refund rule (policy) |
| 5 | Vacant Tatkal berths not released to WL at charting | `[A]` CAG 1.8.5.1 | **Yes** — charting-time release logic |
| 6 | Availability display inconsistent/stale during the spike | `[C]` | **Yes** — read-path/caching design |
| 7 | Aadhaar OTP adds UIDAI + SMS latency at peak | `[B]` | **Yes** — pre-issue booking tokens before the window |
| 8 | Same-berth double allotment at quota/path seams | `[A]` CAG 1.8.9 | **Yes** — interval-occupancy allocation primitive |

---

## 5. How other countries solve this

### 5.1 China — 12306 `[B]`

The closest analogue by scale, and the most instructive because **it failed publicly first, then fixed it.**

- **2012 Spring Festival collapse**: ~20M daily visitors, up to **1.4 billion clicks/day**, peaks around **26,000 QPS**. The site buckled and it became a national story.
- **The fix**: the 12306 team brought in **Alibaba**, explicitly borrowing Singles' Day flash-sale expertise. By 2013 the optimised site sold **3.64M tickets in a peak day**, ~40% of national rail sales.
- **Techniques**: in-memory data grid (GemFire) for inventory, aggressive read/write separation, distributed caching, later **Spring Cloud Alibaba**, **ShardingSphere** horizontal sharding, **Redis** caching, **RocketMQ**, **Sentinel** for rate limiting/circuit breaking.
- **The policy change that mattered most**: 12306 moved away from pure FCFS to a **staged-release + candidate (候补) model** — a waitlist-with-auto-fulfilment where the system fills your request from cancellations rather than making you race for them.

> **The transferable lesson is the last bullet, not the tech stack.** China threw a lot of infrastructure at the problem and it helped, but the thing that actually defused the stampede was **changing what users compete for**. Candidate-mode converts a race into a queue.

### 5.2 Japan — MARS `[B]`

- Multi Access seat Reservation System, JR Group. Designed late 1950s at JNR's R&D institute, built with **Hitachi**, live at Tokyo Station **18 January 1960**. **Recognised as an IEEE Milestone in August 2025.**
- MARS-1: 400,000-bit magnetic drum holding the seat file; 3,600 seats/day, 15 days ahead. Evolved into a **task-sharing multicomputer architecture**, absorbed the Shinkansen in 1965, still running after 60+ years.
- **Why it's relevant**: MARS solved seat-file consistency with a **single authoritative seat file and task-sharing**, not distributed locking — the same insight as PRS's per-train ownership. It is also the strongest evidence that **an incrementally evolved, well-partitioned reservation core outlives every rewrite fashion.**

### 5.3 Korea — KORAIL / SRT `[B]` ← **most relevant to your redesign**

- For major holidays (Chuseok, Seollal), Korea uses an **apply-then-draw lottery**, not first-come-first-served. You apply inside a window; seats are drawn. **Being fast is worthless; only applying matters.**
- KTX and SRT run separate draws, so applying to both improves odds.
- Yet macro/bot blocking still exploded from **81 cases (2020) to 549,032 (Jan–Aug 2025)** — pressure moves to whatever surface remains.

> **This is the single most directly applicable precedent for Tatkal.** A lottery structurally destroys the bot advantage: speed and parallel sessions confer no edge when allocation is a draw over a window. Combined with the **Aadhaar identity binding Railways already mandated in 2025**, India is unusually well-positioned to run a *deduplicated, one-entry-per-verified-person* draw — something Korea cannot do as cleanly.
>
> Caveat from Korea's numbers: a lottery moves the attack from "book fastest" to "enter most times." **The lottery is only as fair as the identity layer underneath it.** Aadhaar verification is therefore not a bolt-on, it is the load-bearing component.

### 5.4 Taiwan — TRA `[B]`

Policy levers rather than architecture: Railway Act penalties of **5–30× ticket price** for scalping; ID verification at counters; and from **14 April 2025**, six unpaid bookings in a month suspends booking rights for a month. That last one is a cheap, effective anti-hoarding mechanic — **penalise reservation without completion**, which directly targets inventory-squatting bots.

### 5.5 Academic / applied references `[B]`

- *Securing High-Concurrency Ticket Sales: A Framework Based on Microservice* (arXiv 2512.24941) — Spring Cloud Alibaba + Nacos; **Redis Hash as an "inventory token container"** with atomic `INCRBY` deduction to prevent overselling; Canal binlog → RocketMQ for cache sync; Bloom filters against cache penetration ("intercepts 99% of invalid requests"); ShardingSphere sharding; Sentinel rate limiting. Benchmarks: query 817 rps @ 31 ms; purchase 265 rps @ 65 ms (2.01% errors, lab-constrained); core latency 200 ms → 30 ms.
- HSR **seat allocation / overbooking optimisation** literature (PLOS One, Transportation Research Part C/E) — formalises exactly your leg problem: *"a train usually serves multiple OD pairs and the capacity of one leg is shared by passengers from multiple OD pairs that include this leg."* This is the rigorous treatment of Section 3.2, and the place to look for **revenue-optimal leg allocation** if you ever want to move beyond static quota tables.
- *Design and Evaluation of a Distributed Ticket Booking System Using CQRS* (Harrisburg University) — CQRS + Redis distributed locking + Kafka virtual queuing.

---

## 6. Questions you didn't ask — and should

You asked me to flag gaps. These are the ones that will actually determine whether the revamp succeeds.

**Q1 — Which side of the IRCTC/CRIS line are you building on?** (Section 1.1.) This is the blocking question; almost every design decision below depends on it. If you only control the IRCTC layer, quota and allocation are out of scope and your levers are admission control, identity, fairness of access, and the payment path.

**Q2 — What is the target fairness model, and is it legally permissible?** FCFS, lottery, staggered release, or candidate/auto-fulfil? Switching away from FCFS is a **Railway Board policy decision**, not an engineering one. Confirm feasibility before designing for it — this determines whether Section 5.3 is even available to you.

**Q3 — What is the actual measured peak?** Everything public is a vendor/ministry figure. You need real numbers: concurrent sessions at T-0, request rate in the first 10 seconds, read:write ratio, bot fraction. **Design targets derived from press releases are not design targets.**

**Q4 — Idempotency and exactly-once.** "Debited, no PNR" is the top user complaint you can actually fix. Needs end-to-end idempotency keys, a reconciliation ledger, and a compensating-transaction model between IRCTC and PRS.

**Q5 — Payment decoupling.** Can you commit inventory before settlement? This is the highest-leverage change in the whole system (Section 2.3) and it is primarily a *risk/finance* decision, not a technical one.

**Q6 — Identity throughput.** UIDAI Aadhaar OTP rate limits, latency and failure modes at 10:00:00, plus SMS gateway capacity. Pre-issued booking tokens vs. in-window authentication.

**Q7 — Chart preparation and inventory release.** Charting ~8 hours before departure `[B]`; the second chart; post-chart current booking. The CAG found **both** a Tatkal-release gap (1.8.5.1) and advance-vs-current double-allotment (1.8.9) here `[A]`. This seam is under-designed in every blog write-up and is where real bugs live.

**Q8 — Agent/B2B channel.** How is the 30-minute agent embargo actually enforced? Agents are a legitimate high-volume channel *and* the primary tout vector. Rate limits, quotas and authentication for B2B need explicit design.

**Q9 — Aadhaar data handling.** Aadhaar Act compliance, storage prohibitions, audit logging, consent. Get this reviewed by someone who does compliance, early.

**Q10 — Migration and dual-run.** PRS modernisation is migrating **train by train with load-based testing, not a single national flip** `[B]`. Whatever you build must dual-run against the legacy engine and reconcile. Plan the reconciliation harness as a first-class deliverable.

**Q11 — Observability and SLOs.** Define now: p99 allocation latency, oversell rate (**must be zero**), lock-release-race rate, refund-without-PNR rate. You cannot improve the Tatkal experience without measuring it during the 60 seconds that matter.

**Q12 — Degradation strategy.** What does the system do when it *is* overwhelmed? Queue with honest position, shed load, or fail fast? "Shows a spinner and then an error" is the current answer and it is the worst one.

---

## 7. Annotated source index

### Primary `[A]`

| Source | URL | Why it matters |
|---|---|---|
| **CAG Audit, Report No. 11 of 2007 (Railways), Ch. 1 — Computerised PRS** | https://cag.gov.in/uploads/icisa_it_reports/15db5cf8539e7f66e05214564e6b5d01-062458ba555d481-41751685.pdf | **The single most valuable document found.** IMPRESS/CONCERT history, C+FORTRAN, five PRS sites and site codes D/B/C/M/S, quota codes GN/LD/**CK**, quota & command & location privileges, train profile / ISF / Fare Dump, network topology, **documented same-berth double allotments incl. the Bokaro/Ranchi segment-overlap case**, Tatkal berths not released at charting. Local extract: `docs/sources/cag_prs_audit.txt` |
| **IRCTC official Tatkal FAQ (PDF)** | https://contents.irctc.co.in/en/tatkal_faq.pdf | Authoritative Tatkal rules. **Contains the "actual distance, not end-to-end / same berth in multiple legs till charting" line** that answers the multi-station question. Local extract: `docs/sources/irctc_tatkal_faq.txt` |
| **CRIS — PRS project page** | https://cris.org.in/loadpage?page=proPRS | 3-tier client-server, 4 data centres, distributed DB, 25,000+ bookings/min, 20.5 lakh pax/day, 5+ lakh concurrent |
| **PIB — NGeT launch release** | https://www.pib.gov.in/newsite/PrintRelease.aspx?relid=112822 | Official 2014 capacity: 2,000 → 7,200 tickets/min |
| Indian Railways — Tatkal scheme page | https://www.indianrail.gov.in/enquiry/StaticPages/StaticEnquiry.jsp?StaticPage=tatkal_Scheme.html | Official scheme text |
| Indian Railways — quota codes | https://www.indianrail.gov.in/enquiry/StaticPages/StaticEnquiry.jsp?StaticPage=quota_Code.html | Canonical quota code list |

### Secondary, corroborated `[B]`

| Source | URL | Brief |
|---|---|---|
| Gaurav Sen — IRCTC research thread | https://x.com/gkcs_/status/1739004841790263768 | Months of research; IRCTC-as-wrapper, CONCERT distributed DB, per-region routing, Secunderabad as DR. **Explicitly states the allocation algorithm is undocumented** — the best available "known unknowns" list |
| Gaurav Sen — LinkedIn follow-up | https://www.linkedin.com/posts/gkcs_irctc-systemdesign-indianrailways-activity-7144770368879194112-OJad | Same research, extra discussion |
| CRIS PRS modernisation reporting | https://jharkhandstatenews.com/article/top-stories/11664/ | 1.25 lakh tickets/min target, cloud-native microservices |
| PRS upgrade — capacity detail | https://www.india.com/news/india/indian-railways-big-update-on-reservation-upgrading-system-to-handle-1-5-lakh-bookings-a-minute-tatkal-booking-8498646/ | 1.5 lakh bookings/min, 40 lakh enquiries/min, current 32,000/min |
| PRS migration timeline | https://deeparrival.com/news/indian-railways-upgraded-prs-migration-august-2026/ | **Train-by-train phased migration, load-based testing, not a single flip** |
| Evolution of PRS | https://pubadmin.institute/electronic-governance/evolution-indian-railways-passenger-reservation-system | IMPRESS on VAX-11/750, VMS, FORTRAN; rollout dates |
| DD India — PRS at 40 | https://ddindia.co.in/2026/08/from-queues-to-clicks-how-indian-railways-passenger-reservation-system-has-transformed-travel-over-four-decades/ | Recent retrospective |
| newsonair — Aadhaar mandate | https://www.newsonair.gov.in/railways-announces-new-rules-for-tatkal-tickets-aadhaar-based-otp-authentication-must-from-july-1 | Govt broadcaster; 1 July / 15 July 2025 rules |
| newsonair — general booking 15 min | https://www.newsonair.gov.in/railways-to-allow-general-ticket-booking-online-only-for-aadhaar-verified-users-during-first-15-minutes-from-next-month | Oct 2025 extension to general quota |
| newsonair — 8-hour charting | https://www.newsonair.gov.in/railway-board-to-prepare-reservation-charts-8-hours-prior-to-train-departure | Chart preparation timing change |
| Deccan Herald — Tatkal rules explainer | https://www.deccanherald.com/india/explained-all-you-need-to-know-about-the-new-rules-for-tatkal-ticket-booking-3582881 | Consolidated 2025 rule changes |
| India TV — tout software | https://www.indiatvnews.com/news/india/irctc-tatkal-system-hackers-pakistani-software-indian-railways-hack-illegal-software-bank-otp-railway-protection-force-646578 | RPF findings on illegal booking software |
| Zee News — CBI scanner | https://zeenews.india.com/india/after-techie-s-arrest-many-irctc-tatkal-booking-softwares-under-cbi-scanner-2071018.html | **Bot mechanics: autofill, CAPTCHA bypass, multi-ID parallel login**; ~25,000 operators, hierarchy, foreign servers |
| Indian Railways News — ANMS/Red Mirchi | https://news.indianrailways.info/illegal-software-to-trick-tatkal-booking-under-cbi-scanner/ | Named tools seized |
| RailYatri — Remote Location Quota | https://blog.railyatri.in/decoding-the-myths-about-remote-location-quota/ | RLWL mechanics; "handful of seats per station" |
| Trainkibaat — quota deep dive | https://trainkibaat.com/2021/04/06/deep-dive-into-indian-railways-quota-system-part-1/ | Most detailed community treatment of quota internals |
| Appendix3exam — reservation quotas | https://www.appendix3exam.com/2023/10/indian-railways-reservation-quotas.html | Railway Accounts Dept exam material — closer to internal rules than most blogs |
| indiarailinfo FAQ — CONCERT/IMPRESS/POET/UTS | https://indiarailinfo.com/faq/post/466 | Acronym and subsystem reference (403s to scrapers; open in a browser) |
| RailRestro — RAC/WL types | https://www.railrestro.com/blog/rac-gnwl-pqwl-rlwl-tqwl | GNWL/PQWL/RLWL/TQWL semantics and priority order |

### Enforcement, legality and bot scale `[A]` `[B]`

| Source | URL | Brief |
|---|---|---|
| **Section 143, Railways Act 1989** — bare text `[A]` | https://indiankanoon.org/doc/1706585/ | Penalty: 3 yrs / ₹10,000; min 1 month / ₹5,000; abetment equal |
| **SC judgment, 2025 INSC 51** `[A]` | https://api.sci.gov.in/supremecourt/2017/6192/6192_2017_15_1501_58348_Judgement_09-Jan-2025.pdf | *RPF Kottayam v. Mathew K Cherian* — s.143 is technology-neutral, covers e-tickets |
| LiveLaw — SC on unauthorised e-ticket sale | https://www.livelaw.in/supreme-court/unauthorised-sale-of-railway-tickets-online-offence-supreme-court-restores-cases-for-fraudulent-irctc-site-use-280492 | Case commentary |
| SCC Online — s.143 scope | https://www.scconline.com/blog/post/2025/01/15/s143-railways-act-criminalise-multiple-user-id-irctc-sc-legal-news/ | Business vs personal-use distinction |
| **IRCTC Terms & Conditions** `[A]` | https://contents.irctc.co.in/en/Terms%20and%20conditions.pdf | Prohibits automation/scripting; deactivation right |
| **Railways enforcement data Jul–Dec 2025** | https://the420.in/irctc-deactivates-3cr-fake-ids-60bn-bot-attacks-foiled/ | 3.03 cr IDs, 60.43 bn bot requests, monthly split |
| NewsOnAir — 3 crore IDs deactivated | https://www.newsonair.gov.in/government-deactivates-over-3-crore-suspicious-railway-user-ids/ | Government confirmation |
| Gulf News — Aadhaar OTP on 322 trains | https://gulfnews.com/world/asia/india/aadhaar-otp-verification-now-in-322-trains-for-online-tatkal-booking-30-million-fake-user-ids-busted-1.500376493 | ~65% availability-time improvement |
| **The Quint — Aadhaar-linked IRCTC accounts sold on Telegram** | https://www.thequint.com/news/aadhaar-linked-irctc-accounts-hacked-and-sold-on-telegram | ₹300–400/account, 40+ groups, credential stuffing, mobile-number swap, "Ocean" autofill |
| India TV — Aadhaar OTP live on 322 trains | https://www.indiatvnews.com/news/india/aadhaar-otp-verification-for-online-tatkal-booking-now-active-in-322-trains-vaishnaw-in-parliament-2025-12-11-1021305 | Parliament statement; 211 trains at PRS counters |
| The420 — Tatkal black market ecosystem | https://the420.in/india-railway-tatkal-ticket-black-market-scam-bots-aadhaar-fraud-irctc-exposed-online-racket/ | Bot + Aadhaar fraud racket structure |
| Business Standard — 25mn IDs blocked | https://www.business-standard.com/india-news/irctc-blocks-25-million-user-ids-reason-ticket-fraud-prevention-125072600601_1.html | Enforcement scale |
| Zee News — Operation Thunder, 387 touts | https://zeenews.india.com/india/rpf-arrests-387-touts-across-141-cities-in-crackdown-to-check-misuse-of-train-e-ticketing-and-tatkal-facilities-2211625.html | 276 locations, 141 cities |
| **USENIX Security 2024 — ticket-grabbing apps** `[A]` | https://www.usenix.org/system/files/usenixsecurity24-liu-yijing.pdf | 758 apps, 3,121 versions; paid apps show *no* success-rate gain (p>0.05); 83.4% of entertainment traffic is automation |

### International `[B]`

| Source | URL | Brief |
|---|---|---|
| **arXiv 2512.24941** — Securing High-Concurrency Ticket Sales | https://arxiv.org/html/2512.24941 | Microservice framework; **Redis token-container inventory + atomic INCRBY**, Canal→RocketMQ, Bloom filters, ShardingSphere, Sentinel; with benchmarks |
| 12306 architecture analysis | https://programmer.help/blogs/another-ticket-grabbing-season-is-12306-the-most-powerful-architecture-in-china.html | Detailed teardown of 12306's evolution |
| GemFire at 12306 | https://topic.alibabacloud.com/article/distributed-memory-data-technology-gemfire-12306_2_6_1866447.html | In-memory data grid for seat inventory |
| Chenhao — performance lessons from 12306 | https://topic.alibabacloud.com/article/chenhao-the-performance-technology-of-web-site-caused-by-12306cn_3_15_237591.html | Classic post-mortem of the 2012 failure |
| 12306 journey | https://globaforum.com/the-journey-of-chinas-digital-ticket-platform-12306/ | 2012 collapse → Alibaba collaboration → 2013 recovery |
| Hitachi — MARS-1 IEEE Milestone | https://www.hitachi.com/en/press/articles/2025/08/0829/ | Official Aug 2025 milestone release |
| IPSJ Computer Museum — MARS-1 | http://museum.ipsj.or.jp/en/computer/dawn/0030.html | Magnetic drum seat file, technical detail |
| Wikipedia — MARS | https://en.wikipedia.org/wiki/MARS_(ticket_reservation_system) | Task-sharing multicomputer evolution |
| Kyunghyang — Korea booking turmoil | https://www.khan.co.kr/en/article/202512100910487 | **81 → 549,032 macro blocks (2020→2025)**; proxy-purchase platforms |
| Korealogue — Chuseok KTX 2026 | https://korealogue.com/en/culture/chuseok-ktx-ticket-booking-foreigners/ | **Apply-then-draw lottery model** described |
| Taiwan Railway — booking policy | https://www.railway.gov.tw/tra-tip-web/tip/tip00C/tipC21/view?proCode=8ae4cac3756b7b41017572e5974c178b | ID verification; **6 unpaid bookings/month → 1-month suspension** |
| HSR overbooking & seat allocation | https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0312745 | Formal multi-OD leg-capacity optimisation |
| CQRS ticket booking design | https://digitalcommons.harrisburgu.edu/other-works/32/ | CQRS + Redis locks + Kafka virtual queue |

### System-design write-ups `[C]` — read critically

These are useful for vocabulary and for seeing how others frame the problem. **None of them document actual IRCTC internals.**

- https://medium.com/thesystemdesign/how-irctc-handles-crores-of-users-during-tatkal-booking-f5209531c5cd
- https://aditi22aggarwal-23582.medium.com/irctc-system-design-data-modeling-and-parallel-booking-management-system-edbb440c117a — pessimistic-locking argument
- https://shubhamshrii.medium.com/irctc-tatkal-ticket-booking-high-level-system-design-9a78eb4b0afd
- https://www.systemdesign.academy/interview/design-irctc
- https://getsdeready.com/irctc-system-design/
- https://techyultra.com/tatkal-ticket-booking-system/
- https://medium.com/@hariv.krish47/indian-railway-reservation-system-algorithm-part-1-625961a470dc
- https://www.hellointerview.com/learn/system-design/problem-breakdowns/ticketmaster — best general treatment of virtual queues

---

## 8. Working conclusions

1. **Inventory is partitioned per train to a single owning node, and that is the correct concurrency primitive.** `[A]` Preserve it. Do not replace single-writer sharding with distributed locks.
2. **Berth inventory is interval-occupancy over journey legs, not a counter.** `[A]` Make overlap-freedom a property of the allocation primitive (bitmask + CAS), not a validation check. This is what the CAG's documented double-allotments were missing.
3. **Tatkal has no per-station sub-quota.** `[A]` It is one train+class pool released at one instant, distributed across stations via leg-resale. The thundering herd is designed in, not emergent.
4. **The biggest fixable engineering defect is holding inventory locks across a third-party payment call.** `[B]` Decouple commit from settlement; add end-to-end idempotency.
5. **FCFS cannot be made fair against bots.** `[B]` Korea's lottery is the most applicable precedent, and India's 2025 Aadhaar mandate provides the identity layer a fair draw requires.
6. **Everything about the internal algorithm is unverified.** `[B]` Before committing to a design, get the real quota tables and the real peak-traffic profile. Sections 6 Q1–Q3 are blocking.
