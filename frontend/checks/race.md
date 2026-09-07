# Checks — `/race/[planId]` (v4)

The race screen: countdown → verified-armed → one-tap pay (staged progress stream) →
confirmed / suggester / waitlisted. framer-motion drives the motion (v4 rollout).

## v4 Rollout Checklist

- [x] AppHeader (back link, clock, login)
- [x] Shared `max-w-[1280px]` left edge (content column `max-w-3xl`)
- [x] `SectionHeader` eyebrow + `text-h2` title
- [x] Surfaces on `rounded-card` / `shadow-level-1`
- [x] Motion via `lib/motion.ts` only
- [x] Suspense fallback is the skeleton shell with `data-ready="true"`
- [x] Pay button full-width saffron with arrow nudge
- [x] Outcome swap animates

## State machine (each forceable via `?state=` for the harness)

`before` (>T−2m) · `armed` (T−2m→0) · `payable` (T−0) · `paying` · `confirmed` · `soldout` ·
`waitlisted` · `reverify` · `error`. When `?state=` is absent the screen derives the state
from the clock (`useServerClock`) and the resolved window (real `/api/window` or
`deriveWindow` fallback). `?state=` always wins for deterministic screenshots.

## Observable

1. `data-ready="true"` on the page root in **every** state above.
2. Navy header band; server-synced clock in mono tabular-nums (the Clock). Back affordance to
   `/`.
3. `before`/`armed`: one large countdown, **Plus Jakarta Sans, `font-extrabold`,
   `tabular-nums` — NOT mono** (precedent: the old ReadyRoom big number). Under `?now=` it is
   frozen. Digits roll on change (framer-motion) except under reduced-motion.
4. Plan summary is visible (train, class, date, passengers, fare total) — the user pre-filled
   everything; nothing to enter here.
5. `armed`: the **ArmedChip** reads "Human-verified · armed" in clear tone with attempts
   remaining and an expiry time (see checks/bots.md). It is a prominent sub-element, not a
   footnote.
6. `payable`: exactly one **saffron** element appears — the "Pay ₹X now" button. It is the
   only saffron on the screen and it lands with a spring (scale+rise) at T−0. Every other
   control is `bg-rail`.
7. `paying`: a staged progress stream with these rows in order — **Proof of presence →
   Wallet hold → Berth allocation → Settlement → PNR reveal**. The active row is marked with
   a text label + a pulsing width bar (**no circular spinner**). Done rows carry a check.
   Rows animate in with a stagger (framer-motion); reduced-motion → instant.
8. `confirmed`: an animated ticket reveal; the PNR renders in `font-mono` (a mono home). One
   primary action taps through to `/pnr/[pnr]` (no auto-redirect).
9. `soldout`: the Berth-allocation row shows "Seats were taken at confirm time" and the
   **Suggester** panel (see below) replaces the stream with ranked alternative cards.
10. `waitlisted`: `BookingOutcome kind="waitlisted"` with a `tabular-nums` position and a
    "Track waitlist →" action to `/waitlist`. Never a green confirmed state.
11. `reverify`: the ArmedChip flickers to caution "Re-verifying…" while the payable button
    stays on screen (the screen never drops out of payable). This is the silent-re-arm beat.
12. `error`: `BookingOutcome kind="error"` with the exact backend copy, plus a held-funds
    honesty line when a wallet hold is outstanding ("₹X held — releases automatically").
13. Between T−5s and submission nothing animates except the clock and the progress stream
    (quiet-zone rule survives into v2). Tokens only; touch targets ≥44px.

## Booking mechanics (RaceScreen owns these)

- First real attempt sends `autoWaitlist: false` so a sell-out returns 409 → `soldout` state
  (waitlist becomes a *choice* in the suggester, not an automatic fate).
- Each attempt: fresh `crypto.randomUUID()` idempotency key → `computeBeaconProof(beacon,
  token, key)` → `submitBooking({ …, token, proof, idempotencyKey })`. In mock mode pass
  `demoState` from `?state=` (`soldout` throws the 409 copy; `waitlisted` returns a WL result).
- 401 re-arm envelope ("This booking could not be verified.") → `armBooking` again → recompute
  proof → retry once, surfaced as the `reverify` chip flicker; payable stays on screen.
- Arm on entering `armed` (T−2m) when `apiBase` set and no unexpired `armCredentials`.
  Same-class rebook reuses the held token; class change re-arms.

## Component contracts

`RaceScreen` (owner: Wave-1 B) — `src/components/RaceScreen.tsx` (state machine + auto-arm +
401/503 handlers; ≤150 lines, extract `PayStream`)
```ts
interface RaceScreenProps {
  planId: string;
  initialEpoch: number;     // from ?now on the server, else server epoch
  frozenNow?: string;       // the raw ?now string; freezes useServerClock
  forcedState?: string;     // ?state=
}
```
Resolves the plan via `usePlansStore` + `findPlan` (fallback to `SEED_PLAN` when missing),
the train via `["trains"]`, the window via `["tatkal-window", …]` with `deriveWindow`
fallback.

`PayStream` (owner: Wave-1 B, internal) — `src/components/PayStream.tsx`. Presentational;
RaceScreen feeds it the current stage list + status and the PNR when revealed. Contract is
internal to Wave-1 B.

`Suggester` (owner: Wave-1 C, imported by RaceScreen) — `src/components/Suggester.tsx`
```ts
import type { Suggestion } from "@/lib/rank";
interface SuggesterProps {
  suggestions: Suggestion[];         // from rankAlternatives(...)
  passengerCount: number;
  onPick: (choice: Suggestion) => void;   // rebook with this alternative (same saved details)
  busyKey?: string | null;           // keyOf(train,class,date) currently rebooking → "Re-arming…"
}
```
Cards cascade in (60ms stagger, y-spring). Each card: rank label, train/class/date, big
`tabular-nums` "N% likely to confirm" (text-labelled), fare delta (`fareDeltaLabel`),
departure delta (`departureDeltaLabel`), the reassurance line "Same passengers · same wallet —
nothing to re-enter", one "Book this instead →" button (bg-rail). The waitlist card
(`isWaitlist`) is always last and labelled as joining the original.

## v4.2 demo

- [ ] `?rehearse=1&lead=30` starts near 09:59:30 and the header clock advances in IST.
- [ ] The `Rehearsal · 10:00 opening` pill is visible beside the live countdown.
- [ ] The Pay button remains locked before T−0, then unlocks at the rehearsal opening.
- [ ] Race telemetry shows measured Armed, Request sent, and booking-response timestamps with millisecond timings.
- [ ] The benchmark strip shows allocator, fast-reject, overlap, and live DynamoDB figures.
- [ ] `Rehearse sold-out` identifies shard `12658 · SL · YYYY-MM-DD` and the fast-reject explanation is visible after the real booking returns 409.
- [ ] The confirmed outcome includes a PNR, coach/berth, and `Confirmed at` timestamp when its link is followed.

## Group booking (G1)

- [ ] `?state=confirmed` with the seeded two-passenger plan shows `Both confirmed` in `data-testid="group-outcome"` and lists both PNRs.
- [ ] `?state=partial` shows `1 of 2 confirmed — Ravi Rao waitlisted` with CNF and WL rows plus `Track waitlist →`.
- [ ] Group telemetry renders one labelled row per passenger and the pay stream reports berth and PNR details for the group.
