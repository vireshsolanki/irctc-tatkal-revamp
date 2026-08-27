# Build Guide: Platform 10 — Frontend Agent Playbook (Next.js)

> Read DESIGN.md first. This file covers product behavior, architecture, performance,
> and how to build with minimal tokens. Backend does not exist yet — everything runs
> against a mock API defined here, swappable later by changing one base URL.

---

## 1. Product Frame

**Job to be done:** "When Tatkal opens at 10:00 AM, I want my entire booking already
assembled so I can secure a seat with one tap before they run out."

**North star: win the race before it starts.** IRCTC's failure is making users do work
(login, refresh, filter, fill forms) *after* 10:00:00, when every second costs the
ticket. Our frontend moves every decision before the bell. After 10:00:00 the user
performs exactly one tap.

The product centerpiece is the **Ready Room** (right dock): before 10 AM the user picks
train + class + date, adds saved passengers with one tap each, arms a payment method,
and the dock shows "All set — fires at 10:00:00". The Book action is pre-staged; at
T-0 it becomes active (backend will later make it literal).

Emotional job: replace panic with trust. Trust = honest freshness labels, a clock that
matches the server, and zero surprises after login.

---

## 2. The Seven Fixes (observed IRCTC failures → specs)

### F1. Session dies at exactly 10:00 (login at 9:55 → freeze → re-login → crash)
- **Principle:** never authenticate during the race.
- **Spec:** Session heartbeat pings mock `/api/session` every 60s from T-10min.
  If token expiry falls within [T-5min, T+15min], silently refresh at T-6min.
  Header shows a session state dot: `warm` (green) / `refreshing` (amber, shimmer) /
  `expired` (red + one-tap re-login that preserves the Ready Room). The Ready Room
  state lives in localStorage, so even a full crash-and-reload restores everything.

### F2. Quota selected on search, but availability needs a manual "Refresh" per class
- **Principle:** the user already told us what they want — show it.
- **Spec:** Availability for the selected quota+class loads automatically for every
  train row as it scrolls into view (IntersectionObserver + prefetch). Pattern:
  stale-while-revalidate — render cached numbers instantly, refetch silently, show
  `live · 4s ago` freshness label (DESIGN.md §5). No refresh buttons exist. Manual
  refetch is pull-down on mobile / the freshness label itself is tappable on desktop.

### F3. Prev/Next day buttons → the Signal Strip
- **Principle:** show the week, not a door to the next day.
- **Spec:** 7-day strip per class tab (DESIGN.md §4B). Cells are color-coded by
  availability semantic and are themselves the date navigation. Data for all 7 cells
  arrives in one mock API call (`/api/availability?days=7`). Tapping a cell updates
  the URL search param (`?date=`), so state is shareable and back-button-safe.

### F4. "Confirmation probability" button does nothing
- **Principle:** no dead controls, ever. Prediction is data, not a feature to click.
- **Spec:** Probability renders inline inside the availability badge:
  `WL 65 · ~62% confirms` + 32px meter. Mock API returns `confirmChance: number|null`;
  when null render `est. unavailable`. Tapping the badge opens a small popover
  explaining what the estimate means in one sentence.

### F5. Time filters all preselected — can't tell on from off
- **Principle:** empty filter = no filter, and the UI says so.
- **Spec:** Chips default OFF (hollow). Every chip carries its consequence before the
  click: `Night 18–24 · 2 trains`, `AC 3-Tier · from WL 12` (adopted from Skyscanner's
  "Direct · from ₹7,826"). Selecting turns exactly that chip ON (saffron border + ×).
  A "Filters · 1" badge + "Clear" link appear. Zero chips on → caption reads "Showing
  all departure times". Filter state lives in URL params.

### F6. Train schedule shows every station as an equal row
- **Principle:** the user's journey is the content; the rest is context.
- **Spec:** Schedule modal renders boarding → destination segment expanded. Stations
  before/after collapse into `▸ 3 earlier stations` / `▸ 14 later stations` accordion
  rows. Within the expanded segment, user's boarding + alighting stations get Ink-bold
  + Saffron left rule. Halt time and day-offset stay in mono.

### F7. Login popup closes after login instead of continuing the booking
- **Principle:** never drop intent. Auth is a toll booth, not a dead end.
- **Spec:** Intent preservation: before opening the login sheet, push
  `{action:'book', trainId, classCode, date}` into a `pendingIntent` store
  (Zustand + localStorage). On auth success, replay the intent → user lands inside
  the booking flow at the exact step they attempted. This rule is global: any
  auth-gated action goes through the same store.

### F8. Sort by outcome, not by column (adopted from Skyscanner)
- **Principle:** users don't want "departure ascending" — they want the train most
  likely to get them home.
- **Spec:** Three Outcome Tabs above the list (DESIGN.md §4D), each showing its
  headline value in 22px mono: **Best chance** (highest confirm likelihood),
  **Earliest** (first departure after now), **Cheapest** (lowest fare). Selecting a
  tab re-sorts the list and writes `?sort=` to the URL. Default: Best chance.
  While the 7-day availability check streams in, tabs show skeleton values and the
  progress bar reads `Checking availability · day 5 of 7`.

---

## 3. Screen Map

```
/                      Search (from/to/date/quota) + saved-route chips
/trains                Results: filter chips row, train rows (board header, class
                       tabs, signal strip, availability badge), Ready Room dock
/trains?schedule=ID    Schedule modal (F6) — modal via intercepted route
/book                  One-page booking: passenger chips, berth pref, payment arm
/ready                 Full-screen Ready Room + Clock (the pre-10AM waiting view)
/pnr/[id]              Confirmation, styled like a reservation chart printout
/ops                   Race Ops Dashboard: live metrics, shard board, berth-calendar
                       heatmap (backend /api/ops/dashboard + /api/ops/fragmentation)
/waitlist              Waitlist board for a train/class/date (backend /api/ops/waitlist)
```
Eight views. No more in v1.1. (v1 was six; /ops and /waitlist were added with the
backend integration — human-approved scope change recorded in src/NOTES.md.)

---

## 4. Architecture

- **Next.js 16 (pin exactly; see §7 version policy), App Router, TypeScript strict,
  Turbopack (the default bundler in 16 — do not switch back to webpack).** Server
  Components for shells and static chrome; Client Components only for: Clock, Signal
  Strip, filter chips, Ready Room, booking form. Mark the boundary deliberately —
  client islands stay leaf.

  **Next 16 gotchas for agents** (agents trained on older Next.js WILL get these
  wrong — treat as review-agent checks):
  - `params` and `searchParams` are **async** — always `await` them in pages,
    layouts, and route handlers. Synchronous access is Next-15-era code.
  - `next/image` defaults changed in 16 — irrelevant here since we set
    `images.unoptimized: true` (§7), but don't copy old image config from memory.
  - React Compiler support is stable — enable it; automatic memoization means
    agents should NOT hand-write `useMemo`/`useCallback` unless a profile proves
    the compiler missed something.
  - **Point agents at version-matched docs.** Next 16.3 ships versioned docs for
    AI agents: keep an `AGENTS.md` in the repo root pointing at the docs for our
    pinned version (append `.md` to any nextjs.org docs URL for the markdown
    version). Every subagent context includes this pointer. This is the cheapest
    defense against confidently-stale framework knowledge.
- **State:**
  - Server data → TanStack Query (staleTime 15s; near T-0 the availability query for
    the armed train switches to refetchInterval 5s).
  - Ready Room + pendingIntent → one small Zustand store, persisted to localStorage.
  - Shareable state (date, filters, quota) → URL search params only. Never duplicate.
- **Mock API:** Next.js route handlers under `/app/api/*`. Deterministic seeded data in
  `src/fixtures/trains.ts` (use the real observed shapes: GANDHIDHAM EXP 20686,
  YPR→ST, 00:03→01:38, ₹680, WL107/WL65/WL148/WL60/RAC62 — labelled
  `illustrative: true`). Handlers accept `?latency=` and `?fail=` params so slow/error
  states are demoable. All request/response types live in `src/lib/contract.ts` —
  this file IS the future backend contract; backend swap = change `API_BASE`.
- **Server clock:** `/api/time` returns server epoch; client computes offset once,
  Clock renders `serverNow = Date.now() + offset`. Re-syncs on tab refocus.
- **Styling:** Tailwind v4 with all DESIGN.md tokens as CSS variables in
  `globals.css` (`--color-ink`, `--color-saffron`, …). Components use token classes
  only — a raw hex in a component file fails review.
- **Fonts:** `next/font/local` for Satoshi (download once into `/public/fonts`),
  `next/font/google` for JetBrains Mono. `display: swap`.
- **Allowed dependencies (closed list):** next, react, tailwindcss,
  @tanstack/react-query, zustand, date-fns, lucide-react. Nothing else without a
  written reason in the PR description. No component libraries — primitives are ours.

---

## 5. Performance (frontend-only, measurable)

Budgets (fail the build, not the vibe):
- JS shipped to `/trains` ≤ 170KB gzip. LCP ≤ 1.8s on Fast 3G. INP ≤ 200ms under load.
- The one tap at T-0: input → visual response ≤ 100ms.

Tactics:
1. **Prefetch the race path.** While the user sits in the Ready Room, `router.prefetch`
   `/book` and warm its data. The booking form must render from cache, zero fetches.
2. **Availability preloading (F2).** IntersectionObserver prefetch per row; one
   batched 7-day call per train per class (never per-cell calls).
3. **T-0 quiet zone.** From T-5s: pause all background refetches except the armed
   train's availability; no animations (DESIGN.md §7); no analytics flushes.
4. **Skeletons match layout** exactly — no layout shift on data arrival (CLS ≈ 0).
   Reserve strip/badge dimensions with fixed heights.
5. **Bundle discipline:** date-fns per-function imports; lucide per-icon imports;
   schedule modal and PNR view are `dynamic()` imports; zero moment/lodash.
6. **Mono tabular numerals** (`font-variant-numeric: tabular-nums`) so the Clock and
   strip never reflow.
7. **Measure, don't claim.** Scripts: `pnpm perf` runs Lighthouse CI against a prod
   build; `pnpm drill` runs a Playwright "T-0 drill" — simulates 09:59:50→10:00:10
   with mock latency 800ms and asserts booking submitted < 3s and zero dropped
   interactions. The drill output is demo material.

---

## 6. Build Order, Visual Harness & Subagent Playbook

**Phases — strictly in order, checkpoint after each:**
```
P0   Scaffold: Next + Tailwind + tokens from DESIGN.md §2-3 + fonts + contract.ts
P1   Primitives: Button, Chip, Badge, BoardHeader, Skeleton, FreshnessLabel, Clock,
     OutcomeTabs, SignalStrip
P1.5 HARNESS BEFORE SCREENS: tools/verify.mjs + tools/states.json + checks/ folder
P2   Mock API + fixtures (contract.ts is source of truth)
P3   Screens, one per subagent: /trains → /book → /ready → / → /pnr
P4   Flows: F1 session, F7 intent replay, T-0 arming
P5   Polish pass + perf scripts + a11y sweep
```

### 6.1 The Visual Verification Harness (build this before any screen)

Principle: **the agent verifies with its eyes, not its claims.** "Code compiles" and
"looks correct to me" are not done. Done = the screenshot satisfies the checklist.

**`tools/verify.mjs`** — one command, deterministic output:
- Reuses the running dev server (starts one if absent).
- Reads `tools/states.json` and for each entry: opens the URL, waits for
  `[data-ready="true"]` on the page root, screenshots to `screens/{name}.png`
  (desktop 1280×900 and mobile 390×844 for entries flagged `mobile: true`).
- Prints a one-line summary per state. Exit 0 always — screenshots are the output,
  not a pass/fail (judgment happens when the agent views them).

**Determinism, or screenshots lie:**
- **Frozen clock.** Every mock URL accepts `?now=2026-08-23T09:58:30+05:30`. The Clock,
  countdown, freshness labels, and T-0 logic all derive from this when present.
  A live countdown makes every screenshot differ → false diffs → doom loops.
- **Forced states.** Mock API honors `?latency=3000`, `?fail=1`, `?seed=7`. UI honors
  `?state=` overrides for hard-to-reach states (`?state=session-expired`).
- **Seeded fixtures.** Same seed → identical data → comparable screenshots.

**`tools/states.json` starter set:**
```
trains-default      /trains?seed=7&now=…09:40:00
trains-loading      /trains?seed=7&latency=3000&now=…      (shot at 1s)
trains-error        /trains?seed=7&fail=1
trains-t0           /trains?seed=7&now=…09:59:58            (saffron clock border)
trains-filtered     /trains?seed=7&filters=night
book-filled         /book?seed=7&state=prefilled
ready-armed         /ready?seed=7&state=armed&now=…09:55:00
mobile variants     trains-default, ready-armed  (mobile: true)
```

**`checks/{screen}.md`** — written BEFORE the screen is coded. 5–12 *observable*
statements, each verifiable by looking at a screenshot. Good: "Selected strip cell
has navy fill with white text and its semantic bar is still visible." Bad: "The strip
looks polished." These checklists are frozen once written, like DESIGN.md.

### 6.2 The Loop Protocol (anti-reasoning-spiral rules)

The loop per screen: **Build → verify.mjs → view screenshots → judge against
checks/ → fix → repeat.** Bounded hard:

1. **One issue per cycle.** Fix only the top failing check, then re-verify. Fixing
   three things at once means not knowing which fix worked.
2. **Max 3 cycles per screen.** Cycle 4 does not exist: STOP, write the failing
   check + attempts into `NOTES.md`, mark the screen `BLOCKED`, move to the next
   screen. A human unblocks it. Thrashing costs more than waiting.
3. **Identical-screenshot rule.** If a "fix" produces a pixel-identical screenshot,
   the fix didn't land — the bug is wiring (wrong file, stale import, dead branch),
   not design. Check the import chain; do not redesign the component.
4. **No re-litigation.** DESIGN.md and checks/ are read-only during a build phase.
   If the agent believes a rule is wrong, it writes one line in `NOTES.md` and
   follows the rule anyway. Design changes are a separate, human-approved edit.
5. **No speculative refactors.** Refactor only when a check fails *because of*
   structure. "While I'm here" is banned.
6. **Same-fix memory.** Before attempting a fix, scan `NOTES.md`. If this exact fix
   was already tried on this check, it is banned — try a different hypothesis or stop.
7. **Cycle budget.** One cycle = one edit + one verify run + one screenshot view.
   No full-tree reads inside a cycle; the file map answers "where is X".

### 6.3 Subagent rules (token efficiency)

1. **Minimal context per agent.** A screen subagent receives exactly four things:
   DESIGN.md, its screen's spec section from this file, its `checks/{screen}.md`,
   and `contract.ts` + primitive prop signatures (not implementations). Never the
   whole repo.
2. **Contract-first.** P1 defines every primitive's props as TypeScript interfaces
   *before* implementation. Screen agents code against signatures; they never read
   primitive source.
3. **File map is law.** `/src/FILEMAP.md` (10 lines) declared upfront. Agents create
   only files listed there; no exploratory tree reads.
4. **Small files.** Components ≤150 lines; split before exceeding.
5. **One fixtures file.** `src/fixtures/trains.ts`, seeded. Agents import, never
   re-invent data.
6. **Review agent runs last per phase** with only: the diff, DESIGN.md §8 bans,
   the screenshots, and the checklist. It flags; it does not rewrite.
7. **Notes file.** `/src/NOTES.md` — every agent appends what it tried and what to
   avoid. This is the shared memory that prevents repeated mistakes.

**Definition of done (review agent checklist):**
- [ ] Every state in `tools/states.json` screenshotted; every `checks/` statement
      visibly true in its screenshot (or the screen is marked BLOCKED with notes)
- [ ] Zero raw hex / raw px font sizes in components (tokens only)
- [ ] Numbers in bold warm sans with tabular-nums; mono appears ONLY in the Clock,
      PNR, and freshness timestamps (DESIGN.md §3)
- [ ] No spinner, no dead control, no preselected filter anywhere
- [ ] All 8 fixes demonstrable against mock API (incl. `?latency=2000&fail=0.2`)
- [ ] Keyboard-only booking possible start to finish; focus visible (Saffron ring)
- [ ] prefers-reduced-motion respected; CLS ≈ 0 on /trains
- [ ] Budgets green: `pnpm perf` + `pnpm drill` pass
- [ ] Intent replay works: logged-out Book → login → lands in booking step
- [ ] Portability rules (§7) hold: no edge runtime, no Vercel-only packages,
      API base env-driven

---

## 7. Deployment & Portability (OpenNext)

**Why this section exists.** BWMI judges score "backend, infrastructure and
processes, not just the interface." For a government-scale platform, "runs only on
one vendor's proprietary hosting" is a weakness; "the same build deploys to
Cloudflare Workers, AWS Lambda, or a plain Docker container in a government data
center" is an answer. OpenNext is what makes that true for Next.js — the Deployment
Adapters API it drove is now an official, stable part of Next.js (16.2+), built with
Cloudflare, Netlify, AWS and Google. Say this in the pitch; it costs thirty seconds.

**Deploy targets, in order of preference:**
1. **Demo (default): Cloudflare Workers via `@opennextjs/cloudflare`** — free tier,
   no cold-start pain for a judges' URL, adapter maintained by Cloudflare itself.
   Scripts: `deploy:cf` = `opennextjs-cloudflare build && wrangler deploy`,
   `preview:cf` = local preview in the Workers runtime before shipping.
2. **Fallback (time pressure): Vercel.** Zero config. Acceptable because the
   portability rules below guarantee we can leave at any time.
3. **Sovereignty story (pitch slide, not built): Docker.** `output: 'standalone'`
   in `next.config` produces a self-contained Node server — the "runs in a
   government data center" path. Mention it; don't build it during the hackathon.

**Portability rules (agents must follow — these keep all three targets true):**
- **Node runtime only.** Never `export const runtime = 'edge'` in any route or page.
  The Cloudflare adapter runs the Node runtime on Workers; edge routes are the
  compatibility minefield. One runtime everywhere.
- **No Vercel-only packages.** `@vercel/kv`, `@vercel/og`, `@vercel/blob`,
  `@vercel/analytics` are banned. Nothing in the allowed-dependency list (§4)
  violates this today; keep it that way.
- **No ISR / `revalidate` / cache tags in v1.** Tatkal data is real-time by nature —
  availability is fetched client-side with SWR. Static pages are fully static.
  This sidesteps the exact caching semantics that differ most across platforms.
- **Images:** we ship almost none. Set `images.unoptimized: true` so no target
  needs an optimizer service. Revisit only if real photography enters the app.
- **Env-driven API base.** `NEXT_PUBLIC_API_BASE` — empty string means the local
  mock route handlers; a URL means the future Go backend. This is already the
  contract.ts rule; it's also the portability rule.
- **Version policy (decided Aug 2026 — re-verify at build time).** Pin **Next 16.3.3**
  once the Aug 26 security release lands (it patches one critical vulnerability;
  the 16.2 line is NOT in the patch list, and Next 15 hits end of security support
  Oct 21, 2026 — neither is a safe base). Upgrade Next only in a dedicated commit.
  **Adapter tension + decision rule:** the OpenNext Cloudflare adapter verifies
  Next versions with a short lag (last confirmed: 16.2.x). At deploy time, check
  the adapter's compatibility matrix / release notes: if 16.3 is verified → deploy
  target 1 (Cloudflare). If not yet → deploy target 2 (Vercel) for the demo and
  say so plainly; do NOT downgrade Next below the security patch to satisfy the
  adapter. Security patch > deploy target preference.
- **Dev loop unchanged.** The adapter build is slow by design and runs only at
  deploy. `next dev` remains the harness target; `verify.mjs` never waits on an
  adapter build. Run `preview:cf` once before the final demo to catch
  runtime-specific surprises in the actual Workers runtime.

**What NOT to claim.** Don't tell judges "it runs on anything" — tell them what you
verified: "deployed on Cloudflare Workers today, deployable to AWS Lambda via the
same OpenNext build, and to a plain container for sovereign hosting." Verified,
buildable, plausible — in that order. That's the honesty criterion working for you.
