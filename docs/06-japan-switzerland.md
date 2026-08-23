# Japan and Switzerland — Why They Get Good Reviews

**Companion to:** `04-international-comparison.md` (China, Korea, Taiwan, Indonesia, Bangladesh, Ticketmaster)
Confidence tags: `[A]` primary · `[B]` corroborated secondary · `[C]` inferred

---

## 0. The premise checks out — and the reason is uncomfortable

The satisfaction claim is real:

| | Switzerland (SBB) | Japan (JR) |
|---|---|---|
| Punctuality | **94.1%** on time, 2025 — a record `[B]` | Tokaido Shinkansen average delay **~1.6 min** (2024); historically **~54 seconds/train/year** `[B]` |
| Standard applied | — | **Under 1 minute counts as a delay** — among the strictest definitions in the world `[B]` |
| Customer satisfaction | **80/100**, up from 79.2 in 2024 `[B]` | — |
| Best single day | 28 Dec 2025: **98.6%** on time `[B]` | — |

Now the finding that matters for us:

> **Neither country has better booking technology than India. They removed the need for booking technology.**
>
> Switzerland's answer to "how do you allocate scarce seats fairly?" is that **there is no scarce seat to allocate.** Japan's answer is "some carriages have no reservation at all." Their excellence is in **network design and capacity**, not in allocation software.

That is genuinely humbling, and it needs stating honestly before we mine them for ideas — because the biggest lesson doesn't transfer, and pretending otherwise would be dishonest in a demo.

---

## 1. Switzerland — the allocation problem, deleted

### 1.1 You cannot reserve a seat, and trains cannot sell out `[B]`

> Seat reservation **is not even possible** on most Swiss trains. You turn up, buy a ticket, board, and sit anywhere free. **Trains cannot "sell out"** — regular full-price tickets are sold in unlimited numbers and are valid on any train that day.

Compulsory reservation exists only on a handful of tourist-oriented panoramic services — Bernina Express, Glacier Express, GoldenPass. Optional paid reservation exists on some long-distance trains, and almost nobody uses it.

Sit with what that means. **There is no inventory. No quota table. No booking window. No release instant. No waitlist. No RAC. No touts, because there is nothing to corner.** The entire problem this project exists to solve simply does not arise.

### 1.2 What makes that possible

You cannot decline to ration a scarce resource unless you have made it non-scarce. Switzerland did that deliberately, over decades:

| Lever | Detail `[B]` |
|---|---|
| **Clock-face timetable** (*Taktfahrplan*, since 1972) | Trains leave at the same minute past every hour — memorable, no need to plan |
| **Frequency** | Effectively anywhere-to-anywhere every **30 minutes**, **15 minutes** at peak |
| **Rolling stock** | **340 IC2000 double-deckers**, up to **1,400 passengers each**; CHF 2.3bn programme |
| **Infrastructure** (Rail 2000) | Systematic double-tracking, grade separations, loops — roughly doubling throughput on bottlenecks; **15% average cut in intercity journey times** |

> **The insight:** if a train leaves every 30 minutes, missing one costs you 30 minutes, so nobody fights for a seat on a specific train. **High frequency is a substitute for allocation.** Switzerland spent capital instead of writing an allocation algorithm.

They are also candid about the trade-off: quarter-hourly passenger service would eat freight capacity, and the government will intervene to protect freight relocation targets. **Capacity is finite even there — they just chose to spend it on frequency rather than ration it by booking.**

### 1.3 EasyRide — pay for what you actually travelled `[B]`

Where a ticket *is* needed, SBB inverted the flow. Swipe to check in, swipe to check out. The app determines the route from motion sensors and location, then **buys the correct ticket retrospectively** — always the cheapest applicable fare, honouring Half Fare and regional travelcards, and automatically capping at a Day Pass price when that's cheaper.

- Built on **FAIRTIQ** technology — 145M+ journeys, 1M+ monthly actives, eight countries
- Launched as a 15,000-passenger market test in Oct 2018, network-wide within about a year
- **~10% of all SBB tickets** now sold this way

> **The principle worth stealing: never make the customer predict their journey in advance in order to be charged correctly.** No booking, no race, no wrong-fare anxiety, no refund flow. The system works out what you owe after the fact.

### 1.4 Open data — the part most relevant to our bot problem

Switzerland publishes its transport data properly `[B]`:

- **opentransportdata.swiss** — ~**6 GB** of machine-readable data, built on CKAN, with a recipe book and community forum
- **developer.sbb.ch** — official APIs for journey information, **real-time data via the SIRI protocol**, parking, ticketing, geo-services
- **transport.opendata.ch** — a community API layer on top

**Why this matters enormously to us — see §4.2.** It is, I think, the single most actionable idea in this document.

---

## 2. Japan — a pressure valve, and a core that has outlived everything

### 2.1 MARS — the system, and what its longevity proves `[B]`

| | |
|---|---|
| Full name | **Multi Access seat Reservation System** |
| Built by | Hitachi with JR Systems (Railway Information Systems Co.) |
| Host location | **Kokubunji, Tokyo** |
| In service since | **1960** — the world's first automated railway booking system |
| MARS-1 capacity | 3,600 seat reservations/day, 15 days in advance |
| **Current version** | **MARS 501**, introduced **2002** |
| **Today** | **~1.9 million tickets/day**, **~8 million accesses/day**, **~10,000 terminals** |

> **65 years of continuous service, incrementally upgraded, never rewritten from scratch.** The current generation dates from 2002 and still carries 1.9M tickets a day.
>
> This is the strongest available evidence for a claim in our HLD: **a well-partitioned reservation core outlives every architectural fashion.** CONCERT's per-train single-writer partitioning is the same species of decision. Keep it; don't replace it with distributed locks in the name of modernisation.

Modern front-ends — **Smart EX** (JR Tokai, Tokaido/Sanyo/Kyushu Shinkansen), **Ekinet** (JR East), **e5489** (JR West) — sit on top of MARS rather than replacing it. **Exactly the layering IRCTC has over PRS.** Japan's version simply works, which suggests the layering isn't India's problem.

### 2.2 Non-reserved cars — the pressure valve `[B]`

Most Shinkansen services carry **non-reserved carriages** (自由席, *jiyūseki*) alongside reserved ones. No booking, no allocation, no race — turn up, queue on the platform, sit if there's a seat, stand if there isn't.

> **A whole class of the problem is designed away.** There is no 10:00 stampede for a resource that was never rationed by a booking system.
>
> The trade-off is honest and *visible at the point of choice*: you may have to stand. That is a very different social contract from "you may click at exactly 10:00:00 and still lose to a bot."

### 2.3 The punctuality point

Japan's ~54-seconds-average figure is often told as a culture story. The operational reason is more useful: **Shinkansen run on dedicated tracks used only by high-speed trains**, with no freight or slow local services to interfere.

> Punctuality is bought with **dedicated infrastructure**, and reliability is bought with **an unglamorous core that nobody rewrites.** Neither is a software trick.

---

## 3. Why this does not transfer — the honest part

The temptation is to conclude "India should just abolish reservation like Switzerland." That is wrong, and understanding why sharpens what we *are* building.

### Swiss trains sell **seats for hours**. Indian trains sell **beds for nights**.

```
   Switzerland     Geneva ─────────► St. Gallen        ~4 hours, seated
                   a train every 30 minutes
                   miss one → wait 30 minutes → fine

   India           Delhi ──────────► Guwahati          ~30 hours, sleeping
                   a train perhaps every day
                   miss one → wait a day → not fine
```

| | Switzerland | India |
|---|---|---|
| Typical long journey | A few hours | **20–40 hours** |
| What is sold | A seat | **A bed** |
| Frequency on a route | Every 15–30 min | Often **daily, or a few times a week** |
| Can you stand? | For an hour, yes | **For 30 hours, no** |
| Population served | ~8.5 million | ~1.4 billion `[C]` |

**You cannot turn up and go for a berth on a 30-hour journey.** A bed is inherently exclusive — two people cannot share it for the same night — which is precisely the leg-overlap invariant at the heart of our allocation core. Switzerland never needed that invariant because a seat for two hours is fungible in a way a bed for a night is not.

And frequency cannot be the answer either. Switzerland's substitute for allocation is a train every 30 minutes; on a Delhi–Guwahati corridor that would mean *48 daily long-distance trains* on a network already at capacity. The capital and track simply are not there.

> **So India must allocate. The question is only whether it allocates fairly.** That is the whole project — and this comparison confirms there is no clever way to dodge it.

---

## 4. What genuinely does transfer

### 4.1 Non-reserved capacity as an honest option — from Japan 🟡

India already has unreserved general coaches, but they are notoriously overcrowded — a fallback people endure, not a choice they make. Japan's *jiyūseki* is a **deliberate product**: comfortable, predictable, with a clearly stated trade-off.

A genuinely unreserved-but-**guaranteed-boarding** tier on high-demand trains would serve last-minute travellers better than a 10:00 clicking contest does, and it is far closer to Tatkal's stated purpose (urgent travel) than the current mechanism. **Policy, not code** — but worth naming in the demo as the structural alternative we considered.

### 4.2 🔴 **Publish an official availability API — and take 70% of your traffic back**

This is the one I would act on immediately.

Railways' own figures put **~70% of inbound traffic as automated** (`01-research-dossier.md` §2.4), and a large share of that is not booking at all — it is **bots polling availability**, because there is no sanctioned way to obtain it.

Switzerland's answer: publish ~6 GB of open transport data with real-time SIRI APIs and an official developer portal. **Nobody scrapes SBB, because nobody needs to.**

```
   Today          10,000 bots  ──► scrape HTML at machine speed
                                   adversarial · uncacheable · unidentifiable
                                   fought with Akamai, CAPTCHAs, IP bans

   With an API    10,000 apps  ──► one cached, rate-limited, keyed feed
                                   cooperative · CDN-cacheable · identifiable
                                   costs almost nothing to serve
```

> **You cannot ban your way out of scraping demand; you can only serve it more cheaply than it can be stolen.** An official availability feed converts your largest adversarial traffic source into your cheapest cacheable one — and it composes perfectly with the read/write split already in `03-hld.md` §7, where availability is a popcount projection off the change stream. That projection *is* the feed.
>
> It also has a policing benefit: once a legitimate channel exists, residual scraping is unambiguously bad-faith and far easier to justify blocking.

**This is a strong, cheap, defensible addition to the plan, and it is grounded in a working national precedent rather than invented for a pitch.**

### 4.3 Retrospective fare calculation — from Switzerland 🟡

EasyRide's principle — **never make the customer predict their journey in order to be charged correctly** — is directly relevant to India's unreserved and suburban segments, where check-in/check-out would eliminate queues entirely. Not applicable to reserved long-distance, where a bed must be assigned in advance. Worth naming as a direction, out of scope for us.

### 4.4 Don't rewrite the core — from Japan 🟢

MARS has run since 1960, current generation since 2002, 1.9M tickets/day. **Evidence, not opinion**, that a well-partitioned reservation core is a long-lived asset. Reinforces our decision to preserve CONCERT's per-train single-writer model rather than replacing it.

---

## 5. What to say in the demo

**"Why not just do what Switzerland does?"**
> Because Switzerland sells seats for hours and India sells beds for nights. Their answer to allocation is a train every 30 minutes and no reservation at all — a train cannot sell out there. You cannot stand for 30 hours to Guwahati, and you cannot run 48 daily trains on that corridor. **India has to allocate. Our question is only whether it allocates fairly.**

**"Japan and Switzerland have better technology, don't they?"**
> Not for booking. Japan's core is from 1960 and its current generation from 2002. Their advantage is dedicated track, high frequency, and non-reserved carriages as a pressure valve. **They designed the scarcity out; they didn't out-engineer it.** Where we can borrow is capacity design and open data — and one of those we can do tomorrow.

**"What did you actually take from them?"**
> Two things. Japan proves you shouldn't rewrite a well-partitioned core, which is why we kept CONCERT's model. And Switzerland publishes open transport data with real-time APIs — so nobody scrapes SBB. Roughly 70% of IRCTC's traffic is bots, much of it just polling availability. **Publishing an official feed converts our biggest adversarial load into cheap cached traffic.**

---

## 6. Sources

| Source | URL | Brief |
|---|---|---|
| **SBB — punctuality (official)** `[A]` | https://company.sbb.ch/en/the-company/responsibility-society-environment/customers/punctuality.html | SBB's own punctuality reporting |
| swissinfo — record punctuality 2025 | https://www.swissinfo.ch/eng/swiss-politics/swiss-federal-railways-reports-record-punctuality-in-2025/90842888 | 94.1%; satisfaction 80/100; 98.6% best day |
| **SBB — seat reservations (official)** `[A]` | https://www.sbb.ch/en/help-and-contact/products-services/reservations/seat-reservations/switzerland-and-europe.html | Reservation policy |
| Seat61 — Switzerland guide | https://www.seat61.com/train-travel-in-switzerland.htm | "Trains cannot sell out"; unlimited full-fare tickets |
| MySwitzerland — do I need a reservation | https://help.myswitzerland.com/hc/en-us/articles/360001142609 | Reservation unusual; panoramic exceptions |
| **SBB — EasyRide (official)** `[A]` | https://www.sbb.ch/en/travel-information/apps/sbb-mobile/easyride.html | Check-in/check-out, cheapest-fare and Day Pass capping |
| IRJ — SBB launches EasyRide | https://www.railjournal.com/technology/sbb-launches-easyride-automatic-ticketing-system/ | FAIRTIQ tech; 15,000-passenger test, Oct 2018 |
| FAIRTIQ — SBB case study | https://fairtiq.com/hubfs/Case%20Studies/fairtiq_sbb_case_study_en.pdf | ~10% of SBB tickets via EasyRide |
| **opentransportdata.swiss** `[A]` | https://opentransportdata.swiss/en/ | National open data platform |
| **SBB Developer Portal** `[A]` | https://developer.sbb.ch/apis | Journey info, SIRI real-time, ticketing, geo APIs |
| Liip — building the SBB open data platform | https://www.liip.ch/en/blog/sbb-open-data-plattform | CKAN; ~6 GB machine-readable data |
| Transport API — opendata.ch | https://transport.opendata.ch/docs.html | Community API layer |
| Rail 2000 | https://en.wikipedia.org/wiki/Rail_2000 | 340 IC2000 double-deckers @1,400 pax; CHF 2.3bn; 15% time cut |
| Clock-face scheduling | https://en.wikipedia.org/wiki/Clock-face_scheduling | *Taktfahrplan* since 1972 |
| swissinfo — the Swiss timetable | https://www.swissinfo.ch/eng/democracy/the-swiss-timetable-is-due-to-meticulous-planning/34102496 | Planning method; freight trade-off |
| **MARS (ticket reservation system)** | https://en.wikipedia.org/wiki/MARS_(ticket_reservation_system) | 1.9M tickets/day, 8M accesses, 10,000 terminals, MARS 501 (2002) |
| **Hitachi — MARS-1 IEEE Milestone** `[A]` | https://www.hitachi.com/en/press/articles/2025/08/0829/ | Aug 2025 recognition; development history |
| IPSJ Computer Museum — MARS-1 | http://museum.ipsj.or.jp/en/computer/dawn/0030.html | Magnetic drum, 1960 deployment |
| Japan Guide — Shinkansen | https://www.japan-guide.com/e/e2018.html | Non-reserved (*jiyūseki*) carriages |
| Statista — Tokaido Shinkansen delay | https://statista.com/statistics/1267031/jr-central-high-speed-train-tokaido-average-delay | ~1.6 min average delay, 2024 |
| Tomii — *How the punctuality of the Shinkansen has been achieved* `[A]` | https://www.witpress.com/Secure/elibrary/papers/CR10/CR10011FU1.pdf | Peer-reviewed analysis of punctuality methods |
