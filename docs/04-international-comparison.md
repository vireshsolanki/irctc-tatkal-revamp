# How Other Countries Solve This

**Companion to:** `01-research-dossier.md` · `02-how-it-works.md` · `03-hld.md`
Confidence tags: `[A]` primary · `[B]` corroborated secondary · `[C]` inferred

---

## 0. The headline finding

**No other major railway has a Tatkal.**

Every comparable country faces the same problem — far more demand than seats on peak dates — and not one of them solves it by *deliberately withholding a block of seats and releasing them all at a single instant the day before departure*.

That is worth sitting with. The 10:00:00 stampede is not an unavoidable consequence of scarcity. **It is manufactured by the quota design itself.** Other countries have the same scarcity and no stampede, because they chose a different release mechanism.

India's Emergency Quota (EQ) is the closest global analogue to "held back for late need" — and notably **EQ is not publicly bookable at all** `[B]`. It is allocated administratively. So even within Indian Railways, the "release late scarcity to a public free-for-all" pattern is unique to Tatkal.

---

## 1. The four strategies, and who uses what

| Strategy | Mechanism | Used by | Stampede? |
|---|---|---|---|
| **Yield management** | Price rises as the train fills; no seat is "held back" | Germany, France, most of Europe | **None** |
| **Non-reserved capacity** | Whole cars with no reservation; stand if full | Japan (Shinkansen *jiyūseki*) | **None** |
| **Auto-fulfilled waitlist** | Queue for cancellations; system fills it for you | China (候补 *hòubǔ*) | **Defused** |
| **Lottery / randomised order** | Apply in a window, or randomise queue position | Korea, Taiwan, Ticketmaster | **Defused** |
| **Withheld quota, single release instant** | — | **India (Tatkal) only** | **Manufactured** |

Everyone else picked a mechanism where *being fast confers no advantage*. India picked the one where speed is everything, and then had to fight bots forever as a consequence.

---

## 2. China — 12306

The closest analogue by scale, and the most instructive because it **failed publicly, then fixed it structurally rather than with capacity alone.**

### The 2012 collapse `[B]`
~20M daily visitors, up to **1.4 billion clicks/day**, peaks near **26,000 QPS**. The site buckled; it became a national story. The team brought in **Alibaba**, explicitly borrowing Singles' Day flash-sale expertise. By 2013 the optimised site sold **3.64M tickets in a peak day**, ~40% of national rail sales.

### The technology `[B]`
GemFire in-memory data grid for inventory; read/write separation; later Spring Cloud Alibaba, ShardingSphere sharding, Redis, RocketMQ, Sentinel for rate limiting and circuit breaking.

### The change that actually mattered — 候补 (candidate) `[B]`

Introduced 2019. When a train is sold out, you **submit a candidate order with prepayment** instead of refreshing. The system automatically matches returned or cancelled tickets in submission order and completes the purchase for you.

| Parameter | Value |
|---|---|
| Concurrent candidate orders per traveller | 6 |
| Travel dates per order | up to 3 |
| Total train/date combinations | up to 60 |
| Passengers per order | up to 9 |
| Fulfilment cutoff | 20 minutes before departure |
| **Success rate (Jan 2019)** | **approaching 80%** |

> **This is the single most transferable idea in this document, and it directly fixes India's TQWL problem.** China turned "refresh frantically and hope" into "state your preference once and the system works for you." An 80% fulfilment rate against India's TQWL, which almost never clears, is a stark contrast.
>
> Note the deliberate design: **prepayment at application**. It makes speculative candidate orders costly, which is why 6 orders × 60 combinations doesn't become a hoarding vector.

### Anti-scalping `[B]`
Real-name ticketing (ID required per passenger). 12306 states it is the **sole official channel** with no third-party cooperation. Automated ticket-snatching reclassified as **illegal interference** with official ticketing systems, and platforms required to disable "acceleration" features. A patent was filed in Nov 2021 for *"A Method and System for Preventing Automated Ticket Grabbing."*

---

## 3. The bot ecosystem — peer-reviewed evidence

**Source:** *Tickets or Privacy? Understand the Ecosystem of Chinese Ticket Grabbing Apps*, USENIX Security 2024 `[A]`

This is the most rigorous public study of the exact adversary IRCTC faces. Findings:

### Scale and sophistication
- **758 Chinese ticket-grabbing apps, 3,121 versions** collected in the wild
- A **mature industrial chain**, not hobbyists
- Techniques: abuse of **Android accessibility services**, time synchronisation, CAPTCHA-solving services, multi-IP proxies, emulators multiplexed on one physical device
- Per the 2023 Bad Bot Report cited in the paper, **83.4% of global traffic to entertainment sites is automation**

### The finding that should shape our messaging
> **Paid ticket-grabbing apps do not actually improve success rates.** Chi-square testing showed no significant difference versus a control group (p > 0.05). **8.24% of participants never succeeded even after paying.**

Users are being sold a product that does not work, while surrendering their data.

### The privacy harm
- Apps request **83.7 Android permissions on average**
- **58.8% (446/758) require root privileges**
- Some **persistently capture screenshots** via the MediaProjection API
- Survey of 184 users: **26.63% had used such apps**, and users consistently **prioritise "tickets" over "privacy"**

### Why real-name ticketing matters
The paper notes that **with real-name systems, it became materially harder for scalpers to acquire resources with bots** — forcing the shift from scalper-run bot farms to *user-installed* grabbing apps.

> **This independently validates India's 2025 Aadhaar mandate as directionally correct** — and explains why the residual problem shifted to individual users running apps. It also gives us a public-good argument: a fair allocation model removes the *reason* to install malware that harvests your screen.

---

## 4. Korea — the closest match to what we are proposing

KORAIL runs major-holiday booking (Chuseok, Seollal) as an **apply-then-draw lottery** `[B]`. The operational detail matters:

```
  Sept 3–4    priority groups apply    (seniors, disabled, multi-child families)
  Sept 7–11   general public applies   ← a FIVE DAY window, not five minutes
              · choose date, route, seat count
              · NO PAYMENT at application
  window closes → draw → results posted
  winners confirm and PAY within a deadline
  missed deadline → seats return to the pool
```

Four things to steal outright:

1. **A multi-day application window**, not a multi-second one. This is what deletes the peak.
2. **No payment at application.** Payment happens *after* winning — exactly the inventory/payment decoupling in `03-hld.md` §9, already running in production somewhere.
3. **A payment deadline that returns unclaimed seats**, preventing hoarding.
4. **Priority groups get a separate earlier window** rather than a carved-out quota inside the same scramble. Cleaner than India's approach of many small competing quotas.

### The cautionary number `[B]`
KORAIL/SR blocked **81 macro cases in 2020** and **549,032 in Jan–Aug 2025**. A lottery moves the attack from *"book fastest"* to *"enter most times."*

> **The lottery is only as strong as the identity layer beneath it.** India is better positioned than Korea here — Aadhaar verification gives a cleaner one-person-one-entry substrate than Korea has.

---

## 5. Ticketmaster — the lightest-touch fix, and possibly the best fit

Not rail, but the canonical fairness-versus-bots problem, and it contains **the single most immediately applicable technique we found** `[B]`.

### Randomised queue position

> Fans enter the waiting room 10–15 minutes before the sale. **Ticketmaster assigns a random position — not arrival order.** Joining hours early provides zero advantage. Users are then released in controlled waves of a few hundred, with bot-behaviour checks throughout.

**Why this matters enormously for us:** it destroys the speed advantage **without** requiring a multi-day application window, a draw announcement, or any change to the "book now, find out now" experience users already understand.

```
   Full lottery (Korea)      apply over days → wait → draw → pay
                             ✓ huge peak reduction   ✗ big UX change

   Randomised queue (TM)     arrive at 10:00 → random position → answer in seconds
                             ✓ kills bot advantage   ✓ almost no UX change
                             ✗ peak load unchanged
```

> **This is the direct answer to "don't create new problems for people who already think it's broken."** A user still books at 10:00 and still gets an answer immediately. The only thing that changes is that arriving at 10:00:00.003 stops beating 10:00:00.900. Nobody has to learn anything new.

### Verified Fan — identity-gated registration `[B]`
For the Eras Tour: **3.5M registered, ~1.5M received codes**; the rest were waitlisted or turned away *before a sale existed*. Selection is partly undisclosed signals, partly random.

> Note the load-shedding insight: **most demand was refused before the sale opened**, not during it. Capacity was never the fight.

### Other measures `[B]`
- **13 billion bots blocked across 17,000+ events** (Queue-it virtual waiting room)
- Device-bound tickets with **barcodes rotating every 15 seconds** — kills screenshot resale
- Behavioural biometrics at account creation (mouse movement, swipe, accelerometer) fed to ML classifiers
- Claimed outcome: **~95% of Verified Fan tickets are not resold**

---

## 6. Japan — solve it with capacity design, not allocation

Shinkansen trains carry **non-reserved cars** (自由席 *jiyūseki*) alongside reserved ones `[B]`. No booking, no allocation, no race — turn up, queue on the platform, sit if there's a seat, stand if there isn't.

> **A whole class of the problem is designed away.** There is no 10:00 stampede for a resource that was never rationed by a booking system. The trade-off is honest and visible: you may stand.

Worth asking whether an Indian equivalent — a genuinely unreserved but *guaranteed-boarding* tier on high-demand trains — would serve last-minute travellers better than Tatkal does. It is closer to Tatkal's stated purpose (urgent travel) than a 10:00 clicking contest is.

MARS itself, running since 1960 and an IEEE Milestone as of Aug 2025 `[B]`, is also the strongest evidence that **a well-partitioned reservation core outlives every rewrite fashion.**

---

## 7. Taiwan — policy levers instead of architecture

`[B]`, from Taiwan Railway:

- Railway Act penalties of **5–30× ticket price** for scalping
- ID verification at counters
- **From 14 April 2025: six unpaid booking records in one month → booking rights suspended for one month**

> That last one is cheap, effective, and directly targets **inventory squatting** — reserving without completing. It pairs naturally with our payment-deadline design (§4) and costs almost nothing to implement.

---

## 8. Indonesia — the closest demand profile to India

The Lebaran *mudik* homecoming is structurally similar to Indian festival demand: enormous, date-concentrated, emotionally loaded `[B]`.

| Mechanism | Detail |
|---|---|
| Booking window | **H-45** — 45 days before departure |
| Daily opening | **00:00 WIB** |
| **Staggered release** | Tickets released **per departure date**, one date per day |
| **Group booking cap** | Maximum **10%** of seating capacity |
| Volume | **793,681** regular tickets booked for the 2026 Lebaran period |

> **The staggered per-departure-date release is the notable idea.** Instead of one giant opening, demand is naturally spread across many days because each day only unlocks one travel date. India already gets some of this from the 60-day ARP — but **Tatkal deliberately undoes it** by collapsing everything back into one instant.

The **10% group booking cap** is also a simple, effective anti-bulk measure worth copying.

---

## 9. Bangladesh — the cautionary tale, and the closest institutional match

Bangladesh Railway moved Eid ticketing **fully online in 2023** `[B]`, operated in partnership with Shohoz.

| Year | What happened |
|---|---|
| 2022 | Portal crashed. **~200,000 simultaneous users**; "several lakh hits." A new system faced an alleged cyberattack on day one |
| 2023 | Significant public backlash |
| 2024 | Server upgrades and optimisation. Capacity roughly doubled to **100,000 concurrent users, 8,000 tickets/minute**. Press coverage turned positive |
| 2026 | Still, "**tickets sell out within minutes**" and technical complaints persist |

> **The most important lesson in this document.** Bangladesh did the honest engineering work — doubled capacity, upgraded servers, earned praise — and *the core complaint did not go away*, because scarcity was never a throughput problem.
>
> **This is precisely the trap the Indian PRS modernisation is walking into** with its 32,000 → 1.5 lakh bookings/minute target. Capacity work is necessary and it is not sufficient. If we only make Tatkal faster, we will reproduce Bangladesh 2024: better metrics, same angry users.

---

## 10. Europe — remove the cliff entirely

Germany, France and most of Europe use **yield management** `[B]`: prices rise as a train fills and as departure nears. Combined with *Zugbindung* (ticket valid only on the booked train) and compulsory reservation on high-speed services.

There is no release instant, so there is no stampede. Demand is smoothed continuously by price rather than rationed discretely by a clock.

> **Not directly transferable** — this rations by wealth, which is politically and ethically untenable for Indian Railways as a universal service, and pricing is a government decision in any case. Included because it clarifies what the alternatives actually are: **every system rations somehow.** Europe rations by money, Japan by comfort, China and Korea by queue and lottery, and **India currently rations by reflex speed and bot ownership** — arguably the least defensible basis of the four.

---

## 11. What to steal, ranked

| # | Idea | From | Effort | Impact | Creates new problems? |
|---|---|---|---|---|---|
| **1** | **Randomised queue position** | Ticketmaster | **Low** | **High** | **Almost none — same UX** |
| **2** | Payment *after* allocation, with a claim deadline | Korea | Low | High | No |
| **3** | Auto-fulfilled candidate/waitlist | China 候补 | Medium | **High** (fixes TQWL) | No |
| **4** | Unpaid-booking penalty | Taiwan | **Very low** | Medium | No |
| **5** | Group/bulk booking cap (10%) | Indonesia | **Very low** | Medium | No |
| **6** | Staggered release by departure date | Indonesia | Medium | High | Minor |
| **7** | Priority groups get an earlier window, not a competing quota | Korea | Medium | Medium | No |
| **8** | Identity-gated pre-registration | Ticketmaster | Medium | High | Some — exclusion risk |
| **9** | Full apply-then-draw lottery | Korea | High | **Very high** | **Yes — biggest UX change** |
| **10** | Unreserved guaranteed-boarding tier | Japan | High | High | Policy change |

**Recommended sequence given the "do no harm" constraint:** items 1, 2, 4, 5 first — they are cheap, they create essentially no new complaint categories, and together they remove most of the bot advantage. Then 3 to fix TQWL. Hold 9 as the destination, gated on policy.

---

## 12. What to avoid

- **Capacity-only modernisation.** Bangladesh 2024 is the proof (§9).
- **A lottery without a strong identity layer.** Korea: 81 → 549,032 macro cases (§4).
- **Price-based rationing.** Not ours to decide, and regressive.
- **CAPTCHA as a defence.** Commercial solving services defeat it; USENIX documents this as routine (§3).
- **Assuming bots are a fringe.** 83.4% of entertainment-site traffic is automation (§3).

---

## 13. Sources

### Primary `[A]`
| Source | URL |
|---|---|
| **Tickets or Privacy? Chinese Ticket Grabbing Apps**, USENIX Security 2024 | https://www.usenix.org/system/files/usenixsecurity24-liu-yijing.pdf |
| Taiwan Railway — booking policy | https://www.railway.gov.tw/tra-tip-web/tip/tip00C/tipC21/view?proCode=8ae4cac3756b7b41017572e5974c178b |

### Secondary `[B]`
| Source | URL | Brief |
|---|---|---|
| China Daily — 12306 waitlist launch | http://global.chinadaily.com.cn/a/201905/22/WS5ce5018ba3104842260bd272.html | Official launch of 候补 |
| Baidu Baike — Waitlist Ticket Purchase | https://baike.baidu.com/en/item/Waitlist%20Ticket%20Purchase/1525622 | Candidate limits, 80% success rate |
| Baidu Baike — China Railway 12306 | https://baike.baidu.com/en/item/China%20Railway%2012306/997298 | Platform overview |
| China bans ticket-snatching apps | https://www.thetraveler.org/china-bans-ticket-snatching-apps-leveling-the-travel-playing-field/ | Reclassification as illegal interference |
| 36kr — State Railway on grabbing tools | https://eu.36kr.com/en/p/3661162161234566 | Official statement, sole-channel policy |
| 12306 anti-grabbing patent | https://longbridge.com/en/topics/24174788 | Nov 2021 patent filing |
| SCMP — cat-and-mouse with scalpers | https://www.scmp.com/news/china-insider/article/1402463/ | Long-run enforcement history |
| 12306 architecture teardown | https://programmer.help/blogs/another-ticket-grabbing-season-is-12306-the-most-powerful-architecture-in-china.html | Evolution of the stack |
| GemFire at 12306 | https://topic.alibabacloud.com/article/distributed-memory-data-technology-gemfire-12306_2_6_1866447.html | In-memory inventory grid |
| Seoul Economic Daily — Chuseok booking | https://en.sedaily.com/society/2026/08/14/korail-opens-chuseok-train-ticket-booking-on-sept-3 | Window dates, priority groups |
| Korealogue — Chuseok guide | https://korealogue.com/en/culture/chuseok-ktx-ticket-booking-foreigners/ | Apply-then-draw mechanics, pay-after |
| Kyunghyang — booking turmoil | https://www.khan.co.kr/en/article/202512100910487 | 81 → 549,032 macro blocks |
| Ticketmaster Verified Fan analysis | https://blog.crawlex.net/blog/ticketmaster-verified-fan/ | **Randomised queue position**, identity gating |
| Queue-it — ticket bots | https://queue-it.com/blog/ticket-bots/ | 13bn bots blocked, virtual waiting rooms |
| Prosopo — preventing ticket bots | https://prosopo.io/blog/preventing-ticketing-bots/ | Defence taxonomy |
| Japan Guide — Shinkansen | https://www.japan-guide.com/e/e2018.html | Non-reserved car model |
| Hitachi — MARS-1 IEEE Milestone | https://www.hitachi.com/en/press/articles/2025/08/0829/ | Aug 2025 recognition |
| KAI — Lebaran booking | https://x.com/KAI121/status/1888996353159856534 | H-45, 00:00 WIB, staggered by date |
| Databoks — Lebaran 2026 volumes | https://databoks.katadata.co.id/en/transportation-logistics/statistics/698a84e2b76d5/ | 793,681 tickets, top routes |
| TBS — Bangladesh smooth Eid sales | https://www.tbsnews.net/bangladesh/transport/railway-praised-smooth-online-eid-ticket-sales-824816 | 2024 upgrade: 100k users, 8k tickets/min |
| New Age — BR portal goes down | https://www.newagebd.net/article/166472/chaos-over-bangladesh-railway-ticket-as-portal-goes-down | 2022 crash, ~200k simultaneous |
| Financial Express BD — cyberattack claim | https://thefinancialexpress.com.bd/national/new-train-ticket-system-faces-cyberattack-on-first-day-of-operation-1648299796 | Day-one failure |
| TBS — ticket woes persist | https://www.tbsnews.net/bangladesh/train-ticket-woes-passengers-battle-online-system-and-unauthorised-sales-1389656 | Complaints after upgrade |
| Jon Worth — yield management in rail | https://jonworth.eu/yield-management-and-compulsory-reservation-how-much-of-each-should-we-tolerate-in-railways/ | European model critique |
| Oneindia — Emergency Quota FAQ | https://www.oneindia.com/india/emergency-quota-in-train-faqs-how-many-seats-are-reserved-who-can-apply-and-what-indian-railways-7990949.html | EQ is not publicly bookable |
