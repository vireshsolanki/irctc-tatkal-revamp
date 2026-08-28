# Platform 10 — Product One-Pager

**For:** Build What Moves India
**Audience of this doc:** the design agent building the screens
**One line:** Tatkal booking today is a typing race. We remove the race, not the scarcity.

---

## 1. The problem, stated plainly

Tatkal tickets open at 10:00 AM. Roughly 2 lakh seats. Roughly 20 lakh people wanting them.

That gap is not something software can fix. Seats are physically limited — each one tracked as a journey segment along the route, so a seat is only free if every segment of someone's stretch is free. So the honest question is not *"how do we give everyone a seat"* — it's **"how do we decide who gets the seat, and is that method fair?"**

Today the answer is: **whoever types fastest wins.**

That is the actual selection rule. Not need. Not who tried first. Not luck. Typing speed, plus connection speed, plus how comfortable you are with forms. And the people who need Tatkal most — the ones travelling home at short notice for a funeral, a job, an emergency — are usually the ones with the slowest phone and the least practice with forms.

**So the current system quietly selects against the people it exists to serve.**

---

## 2. What the current journey actually feels like

This is the real sequence, from my own use. The design agent should render this as an emotion line — the shape matters more than the numbers.

| # | Step | What happens | Feeling (-5 to +5) |
|---|---|---|---|
| 1 | Open the site, 9:50 AM | Hopeful. I have a plan. | **+1** |
| 2 | Type route and date | I typed this same thing last month. And the month before. Nothing was remembered. | **-1** |
| 3 | Search | Results show five days at once. I only care about one. | **-1** |
| 4 | Pick class and quota | I already chose Tatkal. The filter shows General again. Did it save? I re-click to be sure. | **-2** |
| 5 | Check availability | A button that is supposed to show my chances either doesn't load or gives a number I don't trust. | **-2** |
| 6 | Log in | Session already timed out while I was waiting. Log in again. Clock is at 9:58. | **-3** |
| 7 | **10:00:00** | Page freezes. Spinner. Is it loading or is it dead? No way to tell. I refresh — and I don't know if refreshing just cost me my place. | **-5** |
| 8 | Passenger details | Now, under maximum pressure, I type names, ages, ID numbers. For four people. My hands are shaking. | **-4** |
| 9 | Captcha | Blurry letters. Wrong. Again. | **-4** |
| 10 | Payment | Bank page loads slowly. OTP arrives late. | **-4** |
| 11 | Result | "No seats available." No explanation of what happened, where I stood, or what to do next. | **-5** |

**The shape of this line is the whole problem.** It starts mildly positive and falls off a cliff at exactly the moment the person has the least ability to cope — no time, no patience, no second chance for a year of festival travel.

Note the design agent should catch: **every single one of steps 2 through 8 could have been done yesterday.** None of them need to happen at 10:00 AM. They only happen then because the system was never designed around the moment that matters.

---

## 3. Who this is for

### Ramesh Yadav — 41, mason, Bengaluru → Gorakhpur
Works construction in Whitefield. Sends money home every month. Goes back twice a year — Chhath and when someone in the family is unwell. Uses a ₹9,000 Android phone on a 4G connection that is fine for WhatsApp and slow for websites. Reads Hindi comfortably, English with effort. Types with one finger.

He has *never once* got a Tatkal ticket himself. He pays a shop near the bus stand ₹400 over the fare and the shopkeeper gets it for him. He knows this is probably not allowed. He does it anyway, because the alternative is not travelling.

**What he needs:** to not be racing. To do the hard part when he has time and calm, and to get the same speed-neutral chance as everyone else the moment the window opens.

### Priya Nair — 29, software engineer, Bengaluru → Kochi
Fibre at home. Fast laptop. Has the passenger details saved in a notes file, ready to paste. She wins maybe 6 times out of 10.

**She is important to this doc for one reason:** under randomized admission, Priya loses her advantage. That is not a bug. Her advantage was never earned — it was bought with a broadband plan. A fair system has to be willing to take something away from the people currently winning, or it isn't actually changing anything.

### The anti-persona — the agent shop
One person, twenty browser tabs, twenty saved profiles, scripts filling forms in 200 milliseconds. Currently the most successful "user" on the platform. Every design decision below should be checked against one question: **does this make his setup less valuable?**

---

## 4. What we changed

**One idea: separate the deciding from the doing.**

Everything a person can decide ahead of time, they decide ahead of time — calmly, on their own schedule, on a slow phone, with help from a family member if needed. The 10:00 AM moment is stripped down to the two things that genuinely cannot be done in advance: proving a real person is present — a proof of presence — and paying.

### The new journey

**Any day before — "Make a plan"**
Route, date, train (or "any train on this route"), class, quota, passengers, ID details. Saved. Verified once. Reusable — Ramesh sets up Bengaluru→Gorakhpur once and reuses it every trip.
→ *Feeling: +2. This is boring admin done on a calm evening. Boring is the goal.*

**9:50 AM — "Ready room"**
One screen. Your plan, shown back to you in plain words: *"3 sleeper seats, Prayagraj Express, 14th November, for Ramesh, Sunita, Aarav."* One button: **I'm here.** Tapping it produces your proof of presence.
→ *Feeling: +3. Nothing to type. Nothing to remember. Just confirm.*

**10:00 AM — The window opens**
Verified, present requests are admitted by the gateway in randomized waves — not first-come, not fastest click. What the person sees is an honest status: what's happening right now, and whether it's their turn yet. No frozen spinner, no guessing whether to refresh.
→ *Feeling: +2. Waiting, but calm — because the waiting is honest.*

**Your turn — "Review and pay"**
Everything is already filled. You read it, you pay — one tap, backed by a signed booking authorization and a RailwayCoins hold placed the moment you confirm. You get a clear window (a few minutes) to do it, and the timer is visible so you know exactly where you stand. If you don't pay, the seat passes to the next admitted request, so nothing is wasted.
→ *Feeling: +4.*

**Outcome**
Confirmed, with the ticket. Or sold out — stated clearly, the RailwayCoins hold released immediately, and a realistic alternative offered (next train, waitlist odds stated honestly, a different date).
→ *Feeling: +3 on success, and crucially around 0 on failure instead of -5. **Losing fairly does not feel like being cheated.***

---

## 5. Why we did *not* fully automate it

The obvious next step would be: skip the presence check, let the system book and pay automatically. We deliberately did not.

**Three reasons:**

**It just moves the unfairness.** If plans fire automatically, the winner becomes whoever set up the most plans, or whoever's plan sits on the best server. The agent shop with twenty profiles wins again. We would have rebuilt the same problem with better manners.

**A person present is the cheapest honest signal we have.** A human being who shows up at 9:55 and taps a button is something a script can fake only at real cost. It doesn't need to be perfect — it needs to make running twenty fake identities annoying and expensive rather than free.

**A ticket is a commitment, not a subscription.** Money should move because a person chose, in that moment, to spend it. Auto-booking and auto-paying on someone's behalf for a ₹1,200 journey is a decision that should stay with the human.

**The trade-off we accept, stated openly:** our version is slightly *more* work at 10:00 AM than a fully automatic system would be. You have to be there. We think that is the correct price for fairness, and we would rather defend that choice than hide it.

---

## 6. Does this actually hurt the agent shop?

In section 3 we promised to check every decision against one question: **does this make his setup less valuable?** Here is the honest scorecard.

| Decision | Effect on the agent shop |
|---|---|
| Plans made in advance | **Helps him slightly.** He can pre-stage twenty plans as easily as Ramesh stages one. We are not pretending otherwise. |
| Randomized admission, not first-come | **Hurts him most.** His scripts exist to shave milliseconds. When the gateway admits verified requests in randomized waves, milliseconds buy nothing — this deletes the entire reason his setup is worth ₹400. |
| Presence check in a ten-minute window | **Hurts him.** Twenty identities now need twenty humans tapping, or a script convincing enough to fake presence twenty times. Either way the cost per identity stops being zero. |
| One plan per person, per train, per day | **Hurts him.** Caps the multiplier. His only remaining lever is identities, not plans. |
| Ticket bound to the verified passenger | **Hurts him structurally.** A ticket he cannot transfer is a ticket he cannot resell. |

### What we are honestly not claiming

We do not eliminate him. A shop with twenty real identities still holds twenty plans.

**But that is a different problem, and a fairer one.** Today he wins because he is *faster*. After this change, twenty identities get twenty equal chances at randomized admission — exactly what twenty ordinary people get. His advantage stops being structural and becomes merely arithmetic.

That reframing matters for where we spend effort: the remaining gap is an **identity** problem, not a **scheduling** problem. It belongs to whoever owns identity verification, not to the booking window. We should say that plainly rather than claim a win we did not earn.

---

## 7. How we would know this worked

A fairness claim that cannot be measured is a slogan. These are the numbers we would hold ourselves to.

**The one that decides everything**

1. **Win rate by connection speed and device class.** Today, success correlates strongly with bandwidth and hardware. Once speed stops deciding, that line should be **flat**. If a ₹9,000 phone on 4G still wins less often than a laptop on fibre, we have not changed the selection rule — we have only redecorated it. *Not yet instrumented.*

**Supporting measures**

2. **Spread across boarding stations.** The backend already computes the Jain fairness index — a standard 0-to-1 score; 1.0 means perfectly even — over per-station allocation counts. Closer to 1.0 means seats are not all being absorbed by the origin station while intermediate stations starve. *Instrumented.*
3. **Share of first-time winners.** Ramesh has never once won a Tatkal ticket. If that population does not move, nothing real happened. *Not yet instrumented.*
4. **Admission verifiability.** Admission order under load is randomized at the gateway and recorded, so it can be audited after the fact — trust should not require taking our word for it. The randomized-admission policy is wired into the booking path today, gated behind a policy setting. *Policy implemented; hosted fairness telemetry not yet measured.*
5. **Time to a clear outcome.** Measured from the moment a person pays to the moment they know their result. Nobody should be left reading an ambiguous spinner. *Partially instrumented.*
6. **Do people who lose understand why?** Qualitative, from user testing. Section 9 argues the failure screen is the actual product; this is the only measure that tells us whether it works. *Not yet instrumented.*

**The counter-metric that keeps us honest**

7. **The resale premium.** Ramesh pays a shop ₹400 over the fare. If that premium does not fall, our fairness is cosmetic — the market is telling us the shop still has an edge we failed to remove. This is the number most likely to embarrass us, which is exactly why it belongs here.

---

## 8. What we are deliberately not solving

**We do not create seats.** Roughly 18 of every 20 people still do not travel on the train they wanted. Everything in this document is about *how* we choose, not *how many* we serve. Any framing that suggests otherwise is dishonest.

**We exclude people who genuinely cannot be present at 10:00.** A night-shift worker, someone in a hospital, someone with no phone that morning. They lose under today's system too — but ours makes the exclusion an explicit design rule rather than an accident, and that raises the obligation to offer them something. We do not have that answer yet, and we should not pretend the presence check is costless.

**We depend on an identity layer we do not own.** Section 6 ends with this and it deserves repeating as a stated risk: if one person can cheaply hold twenty verified identities, the fairness degrades back toward the agent shop. It is only as strong as the verification underneath it.

**We do not touch the offline channel.** PRS counters and the physical shop near the bus stand still exist and still operate on their own rules.

**The rule is blind to need — on purpose.** A person travelling for a funeral and a person travelling for a holiday get identical treatment. Need-based priority sounds obviously right and is, in practice, unbuildable: any field a person can self-declare to improve their chances will be declared by everyone within a week, and we cannot verify grief. We chose one honest, uniform rule over a promise we cannot keep. **This is a real cost, and we would rather name it than quietly hope nobody asks.**

**We move the load; we do not remove it.** 10:00 AM is still a spike. It is a smaller and far more predictable one — presence taps instead of full form submissions — but the peak has not gone away.

---

## 9. Notes for the design agent

**Screens to build:**
1. **Make a plan** — the calm, unhurried setup. Should feel like filling a form with all the time in the world. Big targets, plain language, works one-handed on a small screen.
2. **My plans** — saved plans, reusable, editable.
3. **Ready room (9:50–10:00)** — the plan read back in plain words, a visible clock, one large button.
4. **The window (10:00)** — honest live status while randomized admission runs in the background. Never an ambiguous spinner. The person must always know what is happening and that they have not been forgotten.
5. **Review and pay** — everything prefilled, visible timer, one tap.
6. **Outcome** — success or failure, both handled with equal care. The failure screen is the one that decides whether this product is trusted.

**Tone rules:**
- Plain words, no railway jargon, no product jargon. "3 sleeper seats" not "SL / CNF / 3P". Internally a route can span several journey segments; a screen should always show the plain route a person recognizes, never a segment ID.
- Never show a state the person can't interpret. If we're waiting, say what for and roughly how long.
- The failure screen deserves as much design effort as the success screen. **Most people will lose. Losing fairly, and being told so clearly, is the actual product.**

**What sections 6–8 mean for the screens:**
- **The window screen must show the person their situation honestly, before the window even opens.** "Many people are trying to book this train" is uncomfortable and correct. Hiding it is how you build the false hope that makes losing feel like being cheated.
- **The screens should not imply a visible selection ceremony.** The promise is quieter and just as real: admission order under load is randomized at the gateway and recorded, so it can be audited after the fact. That is a claim for evaluators, not a feature to surface mid-booking.
- **The failure screen must not imply a fixable mistake.** No "try again faster", no "improve your chances". The person did nothing wrong. Offer real alternatives — next train, waitlist position with honest odds, a different date — and nothing that hints the loss was their fault.
- **The presence check needs a visible fallback path.** Section 8 admits we exclude people who cannot be at a phone at 10:00. Until that is solved, the ready-room screen should at least say what happens if you miss the window, rather than silently dropping the person.
