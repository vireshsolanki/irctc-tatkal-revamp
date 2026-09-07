# Checks — Bot-defence surfaces (v2)

Bot defence is a visible pillar, not hidden plumbing. It shows up in three places: the
ArmedChip on `/race` (and PlanCard), a "verification rejects" tile on `/ops`, and a bot-drill
script that demonstrates blocked attacks live.

## Observable

1. **ArmedChip on `/race` armed state** reads "Human-verified · armed", in `clear` tone with a
   text label (never colour alone). It shows attempts remaining ("4 attempts") sourced from the
   arm response `entitlement`, and an expiry time ("expires 10:28 IST") from
   `armCredentials.expiresAt`, rendered as an IST time (mono timestamp is acceptable — it is a
   freshness/token timestamp).
2. ArmedChip degrades honestly: near expiry → `caution` "expiring — re-arming"; after a 401 /
   spend → `held` "Re-arm to continue" with a one-tap re-arm button. `unarmed` (before T−2m) →
   muted "Arms at T−2:00".
3. During `reverify` the chip is `caution` "Re-verifying…" and the payable button remains — the
   screen never leaves the payable state (silent-recovery beat).
4. **`/ops` dashboard** shows a **"Blocked attempts · verification"** stat sourced from
   `metrics.overall.verificationRejects`, distinct from the existing "Rejects" (sold-out) tile.
   In the seeded mock it reads a large non-zero number (bots blocked); legacy mode is 0.
5. The bot-drill script (`frontend/tools/bot-drill.mjs`) prints a rolling `attempts / blocked`
   tally to the terminal; run against the live backend, the ops "Blocked attempts" number
   climbs while a legitimate one-tap booking still confirms.
6. Tokens only; semantic tones always text-labelled; no new dependency beyond framer-motion.

## Component contract

`ArmedChip` (owner: Wave-1 C, imported by RaceScreen and optionally PlanCard) —
`src/components/ArmedChip.tsx`
```ts
export type ArmedChipState = "unarmed" | "armed" | "reverifying" | "expired";
interface ArmedChipProps {
  state: ArmedChipState;
  attemptsRemaining?: number;   // entitlement budget left (from ArmResponse.entitlement, decremented per fire)
  expiresAt?: number;           // epoch ms; ignored when absent
  nowEpoch: number;             // useServerClock value — frozen-safe expiry math
  queuePosition?: number;       // >0 under randomised policy → show "Wave N"
  onReArm?: () => void;         // rendered only in the "expired" state
}
```
Tones: `unarmed` muted · `armed` clear · `reverifying` caution · `expired` held. Copy per §1–2
above. Compute the expiry label from `expiresAt`/`nowEpoch` (do not call `Date.now()` in
render). Component ≤150 lines.

## Ops tile (owner: Wave-1 D) — `src/components/OpsMetricsBoard.tsx`

Add one cell to the existing joined metrics grid: label "Blocked attempts", value
`overall.verificationRejects.toLocaleString("en-IN")`, with a caption "verification" (or
"bots blocked"). Keep the fixed joined-surface border pattern intact (adjust `cellBorder` /
grid count as needed so the surface stays one board, not separate cards). Read
`metrics.overall.verificationRejects` (now present on `OpsModeMetrics`). Do not touch the
other cells' meaning.

## Bot-drill (owner: Wave-1 D) — `frontend/tools/bot-drill.mjs`

Node script, **no dependencies** (global `fetch`). Reads a base URL from
`process.env.API_BASE || "http://localhost:8090"`. Four attack waves against `POST /api/book`,
each expected to be rejected (mostly 401 "This booking could not be verified.", some 400):
(a) no token/proof; (b) forged random token; (c) a stolen but valid-looking proof replayed
with fresh idempotency keys (proof no longer matches → 401); (d) a legitimately armed token
spent past its 4-use entitlement. Print a rolling `sent=… blocked=…` tally (blocked = non-2xx)
and a final summary. It must never point at a real IRCTC host — only the local gateway. Include
a top-of-file comment: authorised local load only.

## Race drill

- [ ] `/ops` renders the "Race drill" card directly under the shard selector chips.
- [ ] Controls row provides request-count chips (100, 500, 1000, default 1000) and Start race / Running… / Stop button.
- [ ] If signed out, button prompts to sign in and opens login menu; when warm, it triggers the concurrent race.
- [ ] Server tops up wallet using `TATKAL_ADMIN_KEY` before race; falls back gracefully if absent.
- [ ] Live progress bar, tile counters (Sent, Confirmed, Fast-rejected, Waitlisted, Wallet, Errors), and latency percentiles update dynamically.
- [ ] Done verdict banner reports zero double bookings, server oversells, and invariant status in clear/held tone.
- [ ] Sample confirmed bookings display coach/berth, PNR, and latency ms.
- [ ] Playwright probe verifies zero double bookings and tiles sum equals 100 on 100 requests.

## Job O2 — Race Console & 1,000 req/s Open-Loop Drill Engine

- [ ] `/ops` restructured around RaceConsole: noise folded away into native `<details>` InventoryDetails.
- [ ] Shard chip wall replaced with `<select>` inside collapsed InventoryDetails.
- [ ] Open-loop scheduler delivers 1,000 req/s via pre-armed token pool (4 book calls per token) over a keep-alive `http.Agent`.
- [ ] Streams 100 ms progress buckets with achieved and peak req/s, cumulative latency histogram (`[5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, Infinity]`), and incremental `newBerths`.
- [ ] Four hand-rolled SVG visualisations: `ThroughputChart`, `LatencyHistogram`, `OutcomeBar`, and `BerthGrid`.
- [ ] `LiveSystemStrip` displays overall req/s, requests, allocations, rejects, oversells, Jain index, and invariant/reconciliation status pills.
- [ ] Preserves `mode: "drain"` for the rehearse sold-out flow.


