# Platform 10 — 2-minute video script

Flow: **Product thinking → System architecture → Ops & evidence → Engineering blog → Live frontend → Ops.**
Speak at a normal pace (~145 words/min). Total ≈ 330 words ≈ 2:20 — trim the [bracketed]
sentences to land closer to 2:00.

> **Sign in first (fixes "booking couldn't be completed"):** in the app header, open the
> account menu and sign in as **`user_000001`** / **`demo-pass-2026`** (any seeded user
> `user_000001`–`user_000003`… works), then type the 4-digit captcha shown. Arming and
> booking are auth-gated; an expired session is why the pay failed.

## Keep these open (in this order) before you hit record

**Browser tabs:**
1. `http://localhost:3001/?tab=thinking` — showcase · Product thinking
2. `http://localhost:3001/?tab=system&section=architecture` — showcase · System explorer, Architecture section
3. `http://localhost:3001/?tab=system&section=ops` — showcase · System explorer, **Ops & evidence** section
4. `http://localhost:3001/?tab=engineering` — showcase · Engineering blog
5. `http://localhost:3000/` — the real app, Plans home (clock is pinned at 10:00, window open) — **sign in here before recording**
6. `http://localhost:3000/race/seed-22998-2a?state=soldout&now=2026-08-28T10:00:00%2B05:30` — forced sold-out → suggester (backup shot, works even in live mode)
7. `http://localhost:3000/ops` — ops dashboard

**Terminal (one window, font size up):**
- `cd C:\Users\Kushal\Desktop\BWMI\BWMI-Hack\frontend` with `node tools/bot-drill.mjs` typed and ready (targets :8090 by default)
- Optional extra shot: `npm run e2e:test:headed` from repo root (live Playwright suite, shows the browser)

**Before recording:** click through every tab once (warms compiles), close bookmarks bar,
120–125% browser zoom so text reads on a phone.

---

## 0:00–0:25 — Product thinking (tab 1: showcase → Product thinking)

*Show the hero, then scroll slowly to the emotion cliff and the "speed is treated like merit" cards.*

> Every day, twenty lakh people race for two lakh Tatkal seats. Today the winner is whoever
> has the fastest connection and the fastest fingers — and the person's hope falls off a
> cliff exactly at ten o'clock. We can't create seats. So we changed the rule: every
> decision moves to a calm day before, and at ten, only one thing is left — review and pay.

## 0:25–0:45 — System architecture (tab 2: System explorer → Architecture)

*Scroll along the eight-step request path, pause on the three principle cards.*

> Here's the path that makes that safe. Everything is prepared before the window —
> identity and money travel inside a signed booking authorization, so at ten, the booking
> path calls no databases for them. The seat decision is two layers: an in-memory
> occupancy record rejects impossible requests in a nanosecond, and a DynamoDB conditional
> write — one that succeeds only if the seat is still free — is the truth. Two servers can
> race for one berth; exactly one wins.

## 0:45–1:05 — Ops & evidence (tab 3: System explorer → Ops & evidence)

*Point at the metric cards, then the invariant card, then scroll to the evidence ladder.*

> And every claim has a scoreboard. This is the measured run from August twenty-eighth:
> one thousand requests, one thousand accepted, zero oversells, zero duplicate PNRs.
> Below it, our evidence ladder — race-condition unit tests, a real browser suite that
> passed fourteen out of fourteen against the live stack, and JMeter load runs. Each rung
> is a stronger claim — [and the page also names what is not proven yet.]

## 1:05–1:25 — Engineering blog (tab 4: Engineering blog)

*Point at each hero metric card as you say its line.*

> The numbers behind that, in plain words. One seat allocation takes eighty-nine
> nanoseconds — that's about eleven million decisions per second on a single core.
> Telling a doomed request "sold out" costs under one nanosecond, so a stampede of
> hopeless requests can't drown the system. And ten thousand simultaneous attempts on
> twelve hundred berths produced zero double-bookings — correct by structure, not by luck.

## 1:25–1:55 — The real product (tab 5: Plans home → open plan → Pay → PNR; then tab 6 for sold-out)

*Open the seeded plan, tap Pay, let the stream run to the PNR. Then switch to the sold-out tab, tap Pay, let the suggester cascade in, tap an alternative.*

> And this is it, live. My plan was made yesterday; the session armed itself — four
> attempts, thirty minutes. One tap. That stream is the real pipeline: proof of presence,
> funds held, one berth committed exactly once, and my PNR. And when seats vanish at
> confirm time? My hold releases instantly and the next-best options are already ranked —
> one more tap, and I'm confirmed.

## 1:55–2:15 — Ops + bot attack + close (tab 7: /ops, terminal beside it)

*Run `node tools/bot-drill.mjs`, let the blocked tally print, refresh /ops so "blocked attempts" climbs.*

> Last thing — I'm attacking my own gateway: forged tokens, replayed proofs, spent
> authorizations. Every wave blocked before touching a seat or a rupee, while a real
> booking still lands. Scarcity is real — a typing race is a choice. We removed the race.

---

# Cheat sheet — know what you're saying

Plain-words explanations of the four areas, plus judge-question ammo.

## 1. System architecture (the request's journey)

The design rule: **do nothing expensive at 10:00 that could have been done earlier.**

1. **Before the window** — the plan holds train, class, date, passengers, and a
   RailwayCoins wallet ready to spend. Account services (Postgres and Redis) do all this
   preparation work off-peak.
2. **T−2 minutes: arming** — the gateway issues a **signed booking authorization**: an
   HMAC-signed token bound to the coach class, good for **4 attempts**, expiring in
   **30 minutes**. From here on, the booking path never needs to call back into account
   services — identity and spending power travel inside the token.
3. **10:00: the proof** — when the window opens, the server publishes a random **beacon**.
   To pay, the browser computes `SHA256(beacon + token + request-ID)`. You can only
   compute it if you're *present after the window opened* — it can't be precomputed at
   9:59 and can't be replayed (the request-ID is duplicate-safe: a repeated request
   returns the original result instead of booking twice).
4. **Allocation, two layers** — first an in-memory **per-segment seat occupancy record**:
   one 64-bit record per berth marks which journey segments are taken, so two passengers
   can share a berth on non-overlapping segments, and an impossible request is rejected in
   under a nanosecond. Then the real commit: a **DynamoDB conditional write** — a database
   write that only succeeds if the seat is still free. Memory is a fast hint;
   **DynamoDB is truth**. Two servers can race for the same berth and exactly one wins.
5. **Settlement** — a fixed-size settlement queue captures the RailwayCoins hold (or
   releases it on failure). If it's saturated, the system declines new work with a clear
   retry signal instead of silently queueing. Slow payments never hold the seat decision
   hostage — the berth commits first, money settles after.

**If asked "why DynamoDB and not Postgres?"** → The booking hot path needs one thing:
an atomic "write only if still free" at high concurrency. Conditional writes give exactly
that. Postgres and Redis still run the account side (users, OTP, wallet) but are isolated
from the booking commit — an account-services outage blocks *arming*, never corrupts
*inventory*.

## 2. Security / bot defence (the four-gate story)

Every booking request passes four gates **before** any seat or money is touched:

| Gate | Blocks | How |
|---|---|---|
| Signature | Forged tokens | Token is HMAC-signed by the server; any tampering breaks it |
| Beacon proof | Pre-computed / replayed requests | Proof needs the beacon that only exists after window-open |
| Entitlement | Token farming | Each authorization allows 4 attempts, then it's spent |
| Randomized admission | Pure speed | Under load, verified requests are admitted in randomized waves — arrival order doesn't decide |

The philosophy: don't try to *detect* bots (an arms race you lose) — **delete the reason
bots are worth paying for**. A bot with a valid identity gets exactly one person's chance,
at one person's cost. `tools/bot-drill.mjs` demonstrates it live: four attack waves, every
request rejected with a 401 at the gate, zero inventory or wallet writes.

Bonus resilience: if the backend restarts, the beacon rotates and old proofs die — the
client detects the 401, silently re-arms, and the booking still lands.

**If asked "what about 20 real people run by an agent shop?"** → Twenty verified
identities get twenty equal chances — the same as twenty ordinary people. The advantage
stops being structural (speed) and becomes merely arithmetic (identities). That residual
is an identity-verification problem, and we say so instead of pretending to solve it.

## 3. Ops & evidence (the important one)

The `/ops` dashboard is the operator's second screen, live from the gateway:

- **Fill per shard** — each train+class inventory partition, occupancy vs capacity
- **Allocations / captures / releases** — the money and seat lifecycle in numbers
- **Blocked attempts (verification rejects)** — every request that failed signature,
  proof, or entitlement checks. This is the bot-defence scoreboard: during the drill it
  climbs into the dozens while legitimate bookings keep confirming.

The **evidence ladder** (each rung is a stronger claim):
1. **Unit + race-condition tests** — allocator, store, gateway, wallet, ledger
   (`go test -race`), including 10,000 concurrent goroutines fighting for 1,200 berths →
   **0 overlapping bookings**.
2. **Live-stack Playwright e2e** — real browser against the real running stack: booking
   flow, auth, idempotent replay, invalid-proof rejection, waitlist, PNR — passed **14/14**
   on Aug 28, 2026.
3. **JMeter load runs on the live stack** — clean **1,000/1,000 accepted** stampede on the
   DynamoDB path with **0 duplicate PNRs and 0 oversells**; the same laptop rig hit its
   limits at 5k (4,223/5,000) and failed at 10k — reported honestly as the rig's boundary.

**The honesty posture (judges reward this):** we clearly label what is *measured*
(everything above), what is *simulated* (the showcase walkthroughs), and what is *still
open* (a distributed 50k proof, an account-services-down drill, hosted fairness
telemetry). Raw artifacts live in `reports/jmeter/` and `docs/09-engineering.md`.

## 4. Engineering blog hero numbers — decoded

First, the units. A **nanosecond (ns)** is one-billionth of a second — a nanosecond is to
one second what one second is to about 32 years. **"/op"** means "per operation": Go's
benchmark harness runs the function millions of times and reports the average cost of one
call. So "89.14 ns/op" = one berth-allocation attempt costs 89 billionths of a second.

- **Allocator · 89.14 ns/op** — one complete "find and commit a berth" decision takes
  89 ns. In the time it takes you to blink (~100 ms), the allocator could make about
  1.1 million seat decisions. Practical meaning: the seat decision is never the
  bottleneck — the network is thousands of times slower than the decision itself.
- **…0 allocs/op** (the note under it) — the code allocates zero new heap memory per
  operation. Why that matters: memory allocations feed Go's garbage collector, and GC
  pauses are what make services stutter exactly when traffic spikes at 10:00. Zero
  allocations = no GC pressure = flat latency under stampede.
- **Fast reject · 0.65 ns/op** — when a train/class is already sold out, saying "no" costs
  two-thirds of a nanosecond (a single cached check). Why it matters: at 10:00 *most*
  requests are doomed — ten people per seat — so the common failure case must be
  near-free, or the losers' requests would drown the winners'.
- **Correctness · 0 overlaps** — the torture test: 10,000 goroutines (lightweight parallel
  threads, i.e. 10,000 simultaneous booking attempts) all fight over 1,200 berths at once.
  Afterward, zero berths had two passengers on overlapping journey segments. This is the
  core promise — no double-booking — proven under maximum contention, not assumed.
- **Live stack · 1k clean** — different kind of number: not a micro-benchmark but the
  whole running system (frontend → gateway → DynamoDB → settlement). A 1,000-request
  JMeter stampede: 1,000/1,000 accepted, zero errors, zero duplicate PNRs. The honest
  boundary: the same laptop rig degraded at 5k and failed at 10k, and a distributed 50k
  proof is still open — the blog says so on the same page.

One line to say on camera if you only remember one thing: "the decision is measured in
nanoseconds, the correctness is proven under ten thousand simultaneous attempts, and the
whole stack survived a thousand-request stampede cleanly."

One-line summary if a judge asks for the engineering story:
> "In-memory occupancy records make the decision fast; DynamoDB conditional writes make
> it correct; signed authorizations and window proofs make it bot-resistant; and a
> fixed-size settlement queue makes payment failures survivable. Each claim has a
> measured number or a named gap."
