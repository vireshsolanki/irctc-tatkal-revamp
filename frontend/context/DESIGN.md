# Design System v2: Platform 10 — Tatkal Booking, Rebuilt

> Single source of truth. Agents reference tokens by name, never raw hex.
> v2 direction: "night departure board" — dark navy chrome anchoring a light, data-dense
> content area. Inspired by Skyscanner's confidence; grounded in Indian Railways material.
> This file is FROZEN during a build phase. Agents may not "improve" it mid-screen.

## 1. Visual Theme & Atmosphere

A branded booking console with two zones:
- **The Chrome** — a deep rail-navy band (header + search summary) that holds identity,
  the clock, and the search context. Feels like a station departure board at night.
- **The Floor** — cool light canvas below, white rows, big mono numbers, semantic
  availability colors. Feels like the platform in daylight: bright, legible, fast.

Density 7 · Variance 4 · Motion 3. Light content, dark chrome. Motion is feedback only
and never runs during the race window (see §7).

## 2. Color Palette & Roles

Three-tier law: every color belongs to one tier. Never mix tiers.

**Tier 1 — Neutrals (cool slate family only; never mix warm grays in)**
- **Midnight Rail** `#0B1E33` — chrome band background, primary buttons, selected
  strip cell / outcome tab fill. This is a *dark neutral*, not an accent.
- **Chrome Text** `#F8FAFC` — text on Midnight Rail
- **Chrome Muted** `rgba(248,250,252,0.64)` — secondary text on Midnight Rail
- **Canvas** `#F2F5F8` — page background below the chrome
- **Surface** `#FFFFFF` — rows, cards, docks
- **Ink** `#0F172A` — primary text on light (Slate-900; pure black banned)
- **Muted Steel** `#64748B` — secondary text, metadata (Slate-500)
- **Hairline** `#E2E8F0` — 1px borders, dividers (Slate-200)
- **Disabled Ash** `#94A3B8` — disabled only

**Tier 2 — Accent (exactly one): Signal Saffron `#C05621`**
Escalation logic — saffron means *the race*, nothing else:
- The T-0 fire button and "armed" indicators in the Ready Room
- Active tab underline, selected filter chip border, focus rings
- The availability-check progress stream
Ordinary actions (Select, Add, Search, secondary CTAs) use **Midnight Rail fill** —
calm navy for routine, saffron only when seconds matter. Never use saffron for status
or decoration.

**Tier 3 — Signature material: Board Yellow `#EFC93D`**
Only inside the station-board train header (§4A) and the wordmark's "10".
Pops hardest on Midnight Rail. Never on buttons, backgrounds, or states.

**Tier 4 — Semantic availability colors (data only, always paired with a text label)**
- **Clear** `#15803D` — AVL
- **Caution** `#A16207` — RAC (yellow-amber, deliberately separated in hue from Saffron)
- **Held** `#B91C1C` — WL
- **Closed** `#94A3B8` — not open / not running

## 3. Typography Rules

- **Primary (everything):** `Plus Jakarta Sans` — a warm, rounded grotesque in the same
  family as Skyscanner Relative. Weights 400 / 500 / 700 / 800. Sentence case everywhere.
- **Numbers are typographic moments, not terminal output.** Big values (outcome tabs,
  departure times, fares, WL counts) are set in the SAME warm face at 700–800 weight,
  22–26px, with `font-variant-numeric: tabular-nums`. This is how Skyscanner makes
  ₹8,002 feel confident instead of robotic.
- **Mono (`JetBrains Mono`) is restricted to exactly three places:** the Clock,
  PNR numbers, and freshness timestamps. Nowhere else. Mono sprawl is banned —
  it is the single biggest "robot console" tell.
- **Labels:** sentence case, 12.5–13px, Muted, weight 500. Uppercase + letterspacing
  is banned everywhere EXCEPT inside the Station Board — uppercase is what a station
  board is.
- **Scale:** 12 / 13 / 14 (base) / 16 / 20 / 26.
- **Banned:** Inter, Geist, serifs, default stacks.
- **Fallback:** `'Plus Jakarta Sans', 'Instrument Sans', system-ui, sans-serif`.

## 4. Signature Elements

**A. The Station Board.** Train identity chip styled as an Indian station name board:
Board Yellow fill, Ink uppercase lettering (+6% tracking), 2px Ink border, 4px corners.
`GANDHIDHAM EXP · 20686`. The one aesthetic risk; keep surroundings quiet.

**B. The Signal Strip (7 running days).** ONE joined white container (16px radius,
soft shadow, no outer border) divided into 7 segments by internal hairlines —
Skyscanner's date-strip construction, not seven separate outlined boxes. Each segment:
date (sentence case, Muted), availability value in bold warm sans colored by semantic,
3px semantic bar at the segment's base. **Selected segment becomes a full-height
Midnight Rail block with Chrome Text; its semantic bar stays visible.** Segments ARE
the date navigation — Prev/Next buttons do not exist. Shows the next 7 *running* days.

**C. The Clock.** Persistent chrome chip: mono digits (one of mono's three permitted
homes), hairline border in Chrome Muted, colon pulses at 1Hz (the app's only perpetual
loop). Server-offset time only. At T-60s the border turns Saffron.

**D. Outcome Tabs (adopted from Skyscanner's Best/Cheapest/Fastest).** One joined
container with internal dividers. Each segment: label in sentence case (Muted, 500),
headline value at 24px / weight 800 in the warm sans:
- **Best chance** — highest confirmation likelihood (`AVL 24` or `~62%`)
- **Earliest** — first departure after now (`00:03`)
- **Cheapest** — lowest fare (`₹680`)
Selected segment: Midnight Rail block, Chrome Text. Sorting by outcome is the product
point: users don't want "sort by departure ascending", they want the train most
likely to get them home.

## 5. Component Stylings

**Elevation over outlines (the de-robotizing law).** Surfaces are borderless white
with a soft cool shadow (`0 4px 14px rgba(11,30,51,.08)`), sitting on the Canvas —
Skyscanner's construction. Hairlines exist only as *internal* dividers inside joined
containers. Outlining every element is banned; it reads as wireframe.

**Radii:** containers 16px · buttons 12px · chips full pill · Station Board stays 4px
(its hard edge is deliberate — the one hard element on the page).

- **Buttons:** chunky — 12px radius, 12–14px vertical padding, weight 700, label may
  carry a trailing → (Skyscanner's "Select →"). Primary = Midnight Rail fill.
  Race actions only = Saffron fill. Secondary = Canvas-gray filled pill, no border.
  Tactile 1px down-translate on press. One primary per view. Dead controls banned.
- **Filter chips (consequence-carrying):** Canvas-gray filled pills, NO border, Ink
  text: `Night 18–24 · 2 trains`, `AC 3-Tier · from WL 12`. ON = Midnight Rail fill,
  white text, ×. Default OFF. Count badge + "Clear" appear only when ≥1 on; zero on →
  caption "Showing all departure times". Never preselect. Saffron stays reserved for
  the race — filter selection is routine, so it inverts to navy.
- **Availability badge:** `[dot] WL 65 · ~62% confirms` inline — value in bold warm
  sans colored by semantic, estimate in Muted, 32px meter. No estimate →
  `est. unavailable`. Never a button.
- **Progress stream (honest loading):** 2px Saffron bar under the Chrome with
  `Checking availability · day 5 of 7` (sentence case, Chrome Muted). No spinners.
- **Freshness label:** `live · 4s ago` — timestamp in small mono (permitted home #3);
  >30s flips to Caution color.
- **Inputs:** label above, error below in plain words. Focus ring 2px Saffron.
  14px radius fields, generous 12px padding — soft, not clinical.
- **Armed state:** the Ready Room's armed card gets a 2px Saffron border on a warm
  tint — the same treatment Skyscanner gives its highlighted deal card, repurposed
  for the only thing we highlight: readiness.
- **Skeletons:** exact-layout shimmer. Circular spinners banned.
- **Empty/error copy:** state what happened + what to do, interface voice, no
  apology, never vague, never destroys work.

## 6. Layout Principles

- Chrome band full-bleed; content max-width 1280px centered.
- Desktop: results column (fluid) + Ready Room dock (320px, sticky right).
  <768px: dock becomes a bottom sheet with a persistent summary bar.
- Filters: one horizontal chip row. No left rail (rails invite preselection and
  eat mobile width).
- CSS Grid for structure; flex inside components. `min-h-[100dvh]` never `h-screen`.
- Touch targets ≥44px. Signal Strip scroll-snaps per cell on mobile — the only
  permitted horizontal scroll.
- No overlaps. No sponsored slots, no cross-sell cards, no wishlist hearts — every
  pixel serves the race.

## 7. Motion & Interaction

- Springs (`stiffness 100, damping 20`) for dock/sheet; 120–160ms ease-out
  opacity/transform elsewhere. Transform + opacity only.
- List cascade (40ms) on first load only, never on refetch.
- `prefers-reduced-motion`: colon stops, cascades off, progress bar becomes static fill.
- Race rule: between 09:59:55 and booking submission, nothing animates except the
  Clock and the progress stream.

**v2 motion update (human-approved scope change):** framer-motion (v13) is now an
allowed dependency for fluid motion in v2 (the scheduled one-tap flow) — spring
transitions (stiffness ~100, damping ~20) for the digit-roll countdown, the staged
pay stream, the ticket reveal, the suggester card cascade, and the shared-layout
plan→race transition are expected, not banned. This supersedes the old minimal
120–160ms-transitions rule above for those surfaces; it does not relax anything
else. The T-0 quiet-zone rule still holds (nothing animates between T-5s and
submission except the clock and the progress stream), design tokens/Saffron law/
text-labelled states still apply, and `prefers-reduced-motion` must collapse all
springs to instant swaps (via framer-motion's `useReducedMotion`).

## 8. Anti-Patterns (Banned)

Design: Inter/Geist/serifs · pure black · purple or neon anything · gradient text ·
second interactive accent · semantic colors as decoration · 3-equal-card grids ·
floating cards for list rows · emojis in UI · circular spinners · custom cursors ·
warm-gray/cool-gray mixing · fabricated metrics (fixtures carry `illustrative: true`).

The three robotic tells (v2 post-mortem — permanently banned):
- **Mono sprawl** — monospace outside its three homes (Clock, PNR, timestamps)
- **Uppercase letterspaced microlabels** — anywhere except inside the Station Board
- **Outline-everything** — borders around cells/cards/chips instead of joined
  containers, internal dividers, and soft elevation

Product (documented IRCTC failures — never reproduce):
- Dead controls · availability behind a manual Refresh · preselected filters ·
  Prev/Next paging where a data strip fits · login that drops intent ·
  device-clock countdowns · any input requested after 10:00:00 that could have been
  collected before.

From Skyscanner, adopted: dark chrome anchor · data-per-cell date strip with inverted
selection · outcome tabs · consequence-carrying filters · honest progress stream.
From Skyscanner, rejected: sponsored banner slot · cross-sell cards · preselected
filter checkboxes · wishlist chrome.
