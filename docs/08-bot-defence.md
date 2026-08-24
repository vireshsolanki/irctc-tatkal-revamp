# Bot Defence Beyond the WAF

**Evidence base:** `01-research-dossier.md` §2.4–2.7 · USENIX Security 2024 · Railways' own enforcement data
**Companion to:** `03-hld.md` §15 (fairness pipeline)

---

## 1. The framing that decides everything

> **You cannot make bots impossible. You can make them unprofitable.**

A tout runs a business. It has revenue (tickets resold at a premium) and costs (accounts, servers, developers, arrest risk). Every defence does one of two things:

```
   raise their COST     ──┐
                          ├──►  margin → 0  ──►  the market dies
   cut their REVENUE    ──┘
```

Most anti-bot work only raises cost, which is an arms race you fund forever. **Cutting revenue is the move nobody makes, and it is the one that ends the game** — a bot that cannot win faster than a human earns nothing, no matter how well written.

That is why §3.1 sits above everything else here.

---

## 2. What does not work — and the evidence

Do not spend hackathon hours on these.

| Defence | Why it fails | Evidence |
|---|---|---|
| **CAPTCHA** | Commercial solving services, priced per thousand | USENIX 2024 documents CAPTCHA-solving as routine infrastructure `[A]` |
| **IP rate limiting** | Residential proxy pools, thousands of exit IPs | Grabbing apps ship with multi-IP proxy support `[A]` |
| **User-agent / header checks** | One line of code to spoof | — |
| **WAF signature rules** | Signatures lag; the ecosystem ships updates continuously | USENIX: apps update on a regular release cycle `[A]` |
| **Client-side JS obfuscation** | Runs on the attacker's machine, therefore belongs to them | — |
| **Proof-of-work** | See §3.6 — **plausibly regressive**, may favour the attacker | — |

Railways already runs Akamai and still blocked **60.43 billion bot requests in six months**, with roughly **70% of all inbound traffic automated**. That is what a well-funded WAF-shaped defence achieves: it blocks an enormous amount and the problem persists.

**Blocking is not winning. Removing the reason to try is winning.**

---

## 3. The layers, ranked by how hard they are to bypass

### 3.1 🥇 Remove the advantage — randomised queue position

**Bypass cost: infinite, because there is nothing to bypass.**

This is `03-hld.md` §15 step ②. Position is assigned at random, not by arrival. Being fast buys nothing.

```
   FCFS          bot at 10:00:00.003  beats  human at 10:00:00.900   → bot wins always
   Randomised    bot at 10:00:00.003  and    human at 10:00:00.900   → identical odds
```

**The bot's entire product is speed. Price speed at zero and the product has no buyers.**

Every other layer in this document is defence in depth. This one is the actual answer, and it is the one item on the list that an attacker cannot engineer around — there is no exploit for "your advantage no longer exists."

> Currently **not wired into the booking path** (`03-hld.md` §15). This is the single highest-value piece of work outstanding.

### 3.2 🥈 Make identity the scarce resource

**Bypass cost: ₹300–400 per account, per our own research.**

The token already carries `entitlement: N`. Enforce it as a hard, signed budget:

- One verified identity → one token → N attempts. No more, ever.
- A bot wanting 50 parallel attempts needs **50 verified identities**, not 50 sessions.
- The constraint stops being technical and becomes **procurement**.

We know the market price: Aadhaar-linked IRCTC accounts trade at **₹300–400 on Telegram**. So a 50-identity operation costs ₹15,000–20,000 *before* it books anything — against a per-ticket margin of a few hundred rupees, with those accounts burned once flagged.

> **This is why identity verification matters even though it does not stop automation.** It converts an unlimited resource (sessions) into a priced one (identities). Combined with §3.1, the bot pays ₹20,000 for odds identical to a person who paid nothing.

### 3.3 🥉 Kill pre-staging — the window beacon

**Bypass cost: forces every request to be constructed live.**

The documented technique, from CBI/RPF enforcement and the USENIX study: **payloads are pre-filled and staged before the window opens**, then fired in one click at 10:00:00.000.

Break it by making a pre-staged request structurally invalid:

```
   09:59:59.999   the beacon does not exist. Nothing can be prepared.
   10:00:00.000   server publishes  B = 32 random bytes   at  GET /window/beacon
   client         proof = SHA256(B ‖ token ‖ idempotency_key)
   server         recomputes and rejects anything that does not match
```

```go
// Beacon is generated at window open and never before.
// A request without it was constructed too early to be legitimate.
func (a *App) verifyBeaconProof(tok, key, proof string) bool {
    b, ok := a.beacons.Current() // empty until the window opens
    if !ok {
        return false
    }
    sum := sha256.Sum256([]byte(b + "\x00" + tok + "\x00" + key))
    return subtle.ConstantTimeCompare([]byte(proof), []byte(hex.EncodeToString(sum[:]))) == 1
}
```

Cheap to build, cheap to verify, and it invalidates the single most common technique in the ecosystem.

> **Honest limit:** a bot can fetch the beacon at 10:00:00.001 and construct its request in microseconds. This kills *pre-staging*, not *speed*. It is only decisive **in combination with §3.1**, where speed has already been made worthless. Together they retire the entire documented playbook.

### 3.4 Device attestation — the strongest technical signal

**Bypass cost: compromising hardware-backed attestation.**

**Play Integrity** (Android) and **App Attest** (iOS) return a cryptographic assertion that the request came from an unmodified app on a genuine device, signed by hardware the attacker does not control.

Why this fits our threat model unusually well — from the USENIX paper's own measurements:

- **58.8% (446/758) of ticket-grabbing apps require root privileges** `[A]`
- Many abuse **Android accessibility services** to drive the UI `[A]`
- Many run **multiple emulator instances multiplexed on one physical device** `[A]`

**Play Integrity detects all three.** Root, emulator, and modified-app are exactly what it reports on. The attackers' own architecture is what makes them visible.

Use it as a **risk signal, not a gate** — attested requests get the fast path; unattested ones get extra scrutiny. A hard gate would exclude web users, older devices, and rooted-but-legitimate users, which is unacceptable for a public service.

### 3.5 Server-side behavioural scoring — no client cooperation needed

**Bypass cost: simulating human variance convincingly.**

Everything here is computed from data you already have. There is nothing to spoof client-side because there is no client-side code.

| Signal | Human | Bot |
|---|---|---|
| Time from token issue → booking | Seconds to hours, wide spread | Machine-tight cluster |
| Inter-request interval on one identity | Irregular | Near-constant |
| Request arrival vs 10:00:00.000 | Spread over seconds | Clustered in the first few ms |
| Passenger list churn | Stable across bookings | Different strangers each time |
| Field-order / header ordering | Browser-consistent | Library-consistent |

> **The most useful signal is variance, not any single value.** Humans are noisy; automation is precise. A cohort whose inter-arrival standard deviation is near zero is not a cohort of people.

**DPDP constraint:** behavioural profiling of **children is prohibited** (`05-india-compliance.md` §6.2). Any scoring must exclude accounts flagged as minors. Design it in now.

### 3.6 ⚠️ Proof-of-work — probably a trap

The instinct is to make each request cost CPU so that 50 parallel attempts cost 50×. In this context it likely **backfires**.

```
   cheap Android phone   16-bit puzzle  ≈  50 ms      ← noticeable, and it is the
                                                        poorest users who wait
   bot on a GPU          same puzzle    ≈  0.05 ms    ← 1000× advantage
```

**Proof-of-work taxes the weakest device hardest and the attacker least.** For a public service where the users you most want to protect are on ₹6,000 handsets, that is regressive — it hands the advantage to whoever has the best hardware, which is precisely the tout.

Include it only as a *tarpit* on already-suspicious traffic, never on the default path.

### 3.7 Catch the operator, not the account

**Bypass cost: perfect isolation between every controlled identity — expensive and rarely achieved.**

Post-hoc, offline, and where enforcement actually gets its wins. Cluster identities by shared attributes and look for one entity behind many accounts:

```
       acct A ─┐
       acct B ─┼── same device fingerprint ──┐
       acct C ─┘                             ├── ONE OPERATOR
       acct D ─── same UPI / card ───────────┤     → suspend the cluster,
       acct E ─── same passenger in list ────┘        not one account
```

**Payment instruments and passenger lists are the strongest edges.** Touts must be paid somehow, and they book for strangers — so the same passenger appearing across unrelated accounts, or one UPI ID funding forty identities, is very hard to hide and very cheap for us to compute.

This is how Railways deactivated **3.03 crore user IDs** — it works, it just works after the fact. Feed the cluster verdicts back into §3.2 so a burned operator loses the whole inventory of accounts at once, not one at a time.

---

## 4. What to build, in order

| # | Layer | Effort | Value | Build for the hackathon? |
|---|---|---|---|---|
| 1 | **Randomised queue position** (§3.1) | Low | **Decisive** | ✅ **Yes — already the top task** |
| 2 | **Token entitlement as a hard budget** (§3.2) | Low | High | ✅ Yes — mostly present |
| 3 | **Window beacon** (§3.3) | Low | High + novel | ✅ **Yes — best effort-to-impact ratio** |
| 4 | Server-side variance scoring (§3.5) | Medium | Medium | 🟡 If time — demos beautifully |
| 5 | Operator clustering (§3.7) | Medium | High, offline | 🟡 Design only |
| 6 | Device attestation (§3.4) | High | High | ❌ Needs a mobile app |
| 7 | Proof-of-work (§3.6) | Low | **Negative** | ❌ No |

**Items 1–3 are perhaps a day's work between them and they retire the entire documented attack playbook**: pre-staging becomes invalid, parallel sessions become priced, and speed becomes worthless.

---

## 5. The demo line

> Railways runs Akamai and still blocks **60 billion bot requests in six months**, with **70% of traffic automated**. Blocking clearly is not working.
>
> We stopped trying to detect bots. **We removed the thing they are for.** A bot's entire product is being faster than you. Randomise queue position and that product is worth nothing — so the arms race ends, because there is no longer a prize at the end of it.
>
> Then we make the remaining attack expensive rather than impossible: one verified identity buys one budget of attempts, and a beacon published at exactly 10:00:00 means nothing can be prepared in advance.

---

## 6. Honest limits

- **A determined attacker with many genuine identities still gets tickets** — proportionally, like everyone else. That is not a failure; **that is the design working.** The goal was never zero bots, it was zero bot *advantage*.
- **§3.1 is the whole thesis.** Layers 2–7 are worth building, but if only one ships, ship the queue randomisation.
- **Operator clustering needs data we do not have in a hackathon** — real payment instruments, real device fingerprints. Design it, do not fake it.
- **Every behavioural signal is an arms race.** The structural ones (§3.1, §3.2, §3.3) are not, which is why they are ranked first.
