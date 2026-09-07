# Platform 10 · 2-minute video script (phase 3)

0:00 to 0:20 the problem, from the Product thinking page. 0:20 to 1:00 the product, end to end. 1:00 to 2:00 what sets us apart: the AI helper, the ops board, and the real AWS proof. About twenty seconds and one number each.

---

## Before you record: know these

**Numbers to say exactly (all measured, all in the showcase)**

| Say | Do not say |
|---|---|
| "Fifty thousand concurrent users on real AWS" | "four fifty thousand requests per second" |
| "One hundred eighty thousand requests, zero errors" | any rate in req/s for the AWS run |
| "Nine thousand tickets in, nine thousand tickets recorded" | "no data loss" without the number |
| "Seventy-seven confirmed seats, seventy-seven distinct berths, zero collisions" | "no double booking, trust us" |
| "We cut the network path to Postgres and Redis mid-test. Five thousand of five thousand tickets still issued." | "we mocked an outage" |
| "One thousand booking attempts a second on a laptop, median answer two milliseconds" | "1,300 req/s" (that was a peak, not the mean) |
| "Ten confirmed out of ten thousand. That is this station's fair share of seventy berths." | "only ten got seats" without the fair-share reason |

**Why the AWS numbers look like this**
- 50,000 is concurrent connections, from 20 AWS load-generator tasks. 9,000 is the number of real single-use booking identities in one batch. Both are true. Do not merge them into one number.
- Of 9,000 bookings, 77 confirmed and 8,923 waitlisted. That is scarcity working, not failure.
- "RDS down" was done by revoking the real security-group rule while traffic was live, then restoring it.
- One honest limit: with the database down, about 1.5% of requests saw a latency spike of up to 30 seconds. Say it if asked. Do not hide it.

**Why the laptop drill shows 10 confirmed**
- 12658 sleeper has 70 berths and 7 boarding stations. The fairness rule gives each boarding station 70 ÷ 7 = 10 berths. The drill boards from one station, so 10 is the cap. Everyone else gets a clear no in about 2 ms, answered from memory before any wallet or database call.

**What the AI helper can and cannot do**
- One model, Sarvam 105B. It either answers, or asks the code to search. Code resolves stations, runs the search, ranks, and checks every fact. The date is always tomorrow.
- It has zero write tools. It cannot save, arm, book, pay, or touch the wallet. The person does that.
- Voice in three languages: English, Hindi, Gujarati. Recording stops when you stop talking.

**Group booking**
- One booking call per passenger on one armed token, one PNR each. Both confirmed, or one confirmed and one waitlisted, and the screen shows both.

**Setup before pressing record**
1. Backend up in planner mode, then restart it so the drill shard is fresh: `docker compose -f docker-compose.yml -f docker-compose.override.yml -f docker-compose.planner.yml restart app`. The ops page must read "10 of 10 berths still bookable".
2. Frontend on :3000, signed in. Tabs open in this order: showcase `?tab=thinking` · `/` · `/race/<your plan>?rehearse=1&lead=5` (open after Save & arm) · `/ops` · showcase `?tab=system&section=planner` · showcase `?tab=proof`.
3. Ops page: select 10k and 1,000 req/s before recording. Do not press Start until the script says so. One run per backend restart.
4. Mic test in Hindi or English. Pick one language for the demo sentence and stick to it.
5. Hide the "Live system" strip if it shows zeros. It lags a few seconds. Point at the verdict box instead.
6. Product thinking page: scroll so the "Hope falls off a cliff at 10:00" graph is on screen before you start. The scarcity numbers sit just above it.

---

## 0:00 – 0:20 · The problem, from the Product thinking page

| Time | Say | Show |
|---|---|---|
| 0:00 – 0:10 | Twenty lakh people. Two lakh Tatkal seats. At ten o'clock the fastest typer wins, and it is usually a bot. | Product thinking page. Point at "20 lakh → 2 lakh · 10 people, 1 seat". |
| 0:10 – 0:20 | Hope falls off a cliff at ten. "No seats available." No reason, no next step. We remove the race, not the scarcity. | Scroll to the emotion graph. Point at the −5 drop. |

## 0:20 – 1:00 · The product, end to end

| Time | Say | Show |
|---|---|---|
| 0:20 – 0:30 | You plan the night before by talking. Say where you are going, in Hindi if you like. | Landing page. Tap the mic: "दिल्ली से पटना कल, स्लीपर, दो लोग". Submit. |
| 0:30 – 0:42 | The helper searches real trains, shows delay, odds and seats, and plans for two people. It cannot book. You do. | Thinking card, then train cards. Point at "2 seats needed". Tap Save & arm. |
| 0:42 – 0:55 | Nine fifty-nine and fifty-five. Already armed. Ten o'clock. One tap. Both seats confirmed, one PNR each. | Race screen from 09:59:55. Tap Pay at 10:00:00. "Both confirmed". |
| 0:55 – 1:00 | If only one seat is left, we say so. The second person is waitlisted, in the open. | Flash the "1 of 2 confirmed" state, or the PNR page. |

## 1:00 – 2:00 · What sets us apart

| Time | Say | Show |
|---|---|---|
| 1:00 – 1:20 | Under the helper is one AI model, Sarvam 105B, in three languages. It talks. Code decides. Code resolves the stations, runs the search, checks every fact, and locks the date to tomorrow. The model has zero write tools. It can never book, pay, or touch the wallet. | Showcase, AI planner section. Point at "The model talks. Code decides." then "ZERO WRITE TOOLS". |
| 1:20 – 1:40 | The ops board fires ten thousand real bookings at one coach, a thousand a second, from this laptop. Ten confirmed, this station's fair share of seventy berths. The rest get a clear no in two milliseconds. Zero double bookings. | Ops page. Press Start at 1:20. At 1:32 point at Confirmed 10, p50 2 ms, the green verdict, the berth grid. |
| 1:40 – 1:57 | Then real AWS. Fifty thousand concurrent users. One hundred eighty thousand requests, zero errors. Seventy-seven confirmed seats, seventy-seven distinct berths. We cut Postgres and Redis mid-test. Five thousand of five thousand tickets still issued. | Showcase, AWS proof tab. The four numbers in the hero, then the navy "We switched the databases off" block: three 5,000 / 5,000 tiles. |
| 1:57 – 2:00 | Scarcity is real. A typing race is a choice. Platform 10. | Showcase footer line. |

---

## Word-for-word narration

Read this as written. Square brackets are actions, not speech. About 300 words, which is two minutes at a calm pace. Pause where there is a full stop.

**0:00 · Product thinking page** [graph on screen]

Every morning at ten, twenty lakh people fight for two lakh Tatkal seats. The fastest request wins, and it is usually a bot. [point at the scarcity numbers] Hope builds all night, then falls off a cliff at ten. [point at the −5 drop] "No seats available." No reason. No next step. Platform 10 removes the race, not the scarcity.

**0:20 · Landing page**

You plan the night before, by talking. [tap the mic] "दिल्ली से पटना कल, स्लीपर, दो लोग." [transcript appears, submit]

**0:30 · Planner**

The helper turns that into a search. [thinking card, then train cards] Real trains. Delay, confirmation odds, Tatkal seats. And it knows this plan is for two people. [point at "2 seats needed"] The helper cannot book. I do. [tap Save & arm]

**0:42 · Race screen**

It is nine fifty-nine and fifty-five, and I am already armed. [countdown reaches 10:00:00] Ten o'clock. One tap. [tap Pay] Both seats confirmed. One PNR each. [show "1 of 2 confirmed" state] And if only one seat were left, the screen would say so. Second passenger waitlisted, in the open. No spinner. No mystery.

**1:00 · Showcase, AI planner section**

Three things set this apart. First, the helper. One model, Sarvam 105B, in English, Hindi and Gujarati. [point at the heading] The model talks. Code decides. Code resolves the stations, runs the search, and checks every fact. [point at ZERO WRITE TOOLS] The model has zero write tools. It can never book, pay, or touch a wallet.

**1:20 · Ops page** [press Start as you begin the sentence]

Second, the ops board. Ten thousand real bookings at one coach. A thousand a second, from this laptop. [chart fills, about ten seconds] Ten confirmed. [point at Confirmed 10] That is this station's fair share of seventy berths, so one city cannot empty the train. The other nine thousand nine hundred ninety got a clear no in two milliseconds. [point at p50 2 ms, then the green verdict] Zero double bookings. Every berth exactly once. [berth grid]

**1:40 · Showcase, AWS proof tab**

Third, real AWS. [hero numbers] Fifty thousand concurrent users. One hundred eighty thousand requests, zero errors. Seventy-seven confirmed seats, seventy-seven distinct berths. [scroll to the navy outage block, three 5,000 / 5,000 tiles] We cut Postgres and Redis mid-test. Five thousand of five thousand tickets still issued, because the booking path never touches them.

**1:57 · Showcase footer**

Scarcity is real. A typing race is a choice. Platform 10.

---

## If you run long

Cut in this order: the 0:55 waitlist line, the Hindi voice line (type instead, saves 8 s), the "checks every fact… tomorrow" sentence at 1:10.

## If something fails on camera

- Ops drill shows 0 confirmed: the shard is drained. Restart the backend, say "let me reseed", and run again.
- Mic does not transcribe: type the same sentence. The rest is unchanged.
- Race shows "one waitlisted" instead of "both confirmed": keep going. The 0:55 line already covers it.
- The drill is still running at 1:40: move on. The verdict box stays on screen when you come back.
