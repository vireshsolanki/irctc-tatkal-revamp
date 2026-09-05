# Design System v4 — Calm Before the Rush, hero-led

> Visual source of truth, dated 2026-09-05. The landing page is the reference implementation;
> the planner and race screens adopt it next. `DESIGN_new.md` is inspiration;
> this file is the implementation contract. Product and race invariants remain unchanged.

## 1. Brand foundation

Platform 10 is fast, precise, calm, and trustworthy: a modern AI travel product with
Indian railway context expressed through small details rather than an IRCTC imitation.

The experience has two connected zones:

- **Night platform:** deep navy marketing hero and application chrome.
- **Daylight floor:** cool light canvas, white surfaces, clear travel data.

Saffron is controlled signal light, not wallpaper. Railway details are restrained:
parallel track lines, timetable rhythm, route arrows, and compact train identity plates.

## 2. Color roles

All component colors come through semantic tokens in `globals.css`; raw hex is forbidden
outside the token file.

### Neutrals

- `navy-950` `#061326` — hero and deepest chrome
- `navy-900` `#0A1B35` — application chrome and dark surfaces
- `navy-800` `#102744` — dark controls and selected states
- `navy-700` `#1A365D` — secondary dark controls
- `slate-900` `#182338` — primary copy on light surfaces
- `slate-600` `#59677D` — secondary copy
- `slate-400` `#96A1B3` — tertiary and placeholder copy
- `slate-200` `#DDE3EC` — hairlines and dividers
- `slate-100` `#F4F7FA` — canvas and subtle controls
- `white` `#FFFFFF` — primary surfaces

### Accent

- `saffron-500` `#FF7A00` — `10:00`, focus, recording, marketing CTA, race action
- `saffron-400` `#FF941F` — hover and glow
- `saffron-100` `#FFF0DF` — selected/accent tint
- `signal-blue` `#265BB4` (`bg-signal`) — hero glow only

Bright saffron uses navy foreground for normal-size interactive labels; white is permitted
only where measured contrast and text size pass WCAG. On product screens, routine actions
remain navy. During the race, the payable action is the sole saffron surface.

### Semantic data

- `clear` `#15803D` — available, confirmed, healthy
- `caution` `#A16207` — RAC, expiring, partial confidence
- `held` `#B91C1C` — waitlisted, failed, destructive
- `closed` `#94A3B8` — disabled or unavailable

Semantic colors are data only and always accompanied by text or an icon label.

## 3. Typography

- **Latin:** Geist variable, weights 400–700.
- **Hindi:** Noto Sans Devanagari.
- **Gujarati:** Noto Sans Gujarati.
- **Mono:** JetBrains Mono, restricted to clocks, PNRs, and freshness/token timestamps.
- Set the nearest page region's `lang` attribute when language changes.

### Key type applications

- **Hero headline:** `text-display font-[650] leading-[0.98] tracking-[-0.03em]`. Only "10:00." is saffron, rendered through the `{time}` placeholder (`split("{time}")`), never through brittle substring matching.
- **Section titles:** `text-h2 font-semibold tracking-[-0.02em] text-ink`.
- **Section eyebrow:** 12px (`text-xs`), font-weight 500 (`font-medium`), uppercase, `tracking-[.14em]`, muted color (`text-muted`), accompanied by a saffron leading dash (`h-px w-3 bg-saffron`).

### Scale

- Display: `text-display` (`clamp(2.5rem, 5.6vw, 4.5rem)`), 650, line-height 0.98, tracking -0.03em
- H2: `text-h2` (`clamp(1.75rem, 3vw, 2.25rem)`), 600, line-height 1.1, tracking -0.02em
- H3: 24px / 600 / 1.2
- Body L: 18px / 400 / 1.5
- Body: 16px / 400 / 1.5
- Body S: 14px / 450 / 1.45
- Caption: 12px / 500 / 1.4

Use tabular numerals for times, fares, positions, counters, and availability. Avoid
uppercase letterspaced microlabels except inside a compact train identity plate or section eyebrows.

## 4. Grid, spacing, and shape

- Base spacing: 8px, with 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 80 / 96 / 128.
- Desktop container: 1280px, 32px gutters, 12 columns, 24px gaps.
- Tablet gutters: 24px. Mobile gutters: 20px.
- Navigation: 80px desktop, 64px mobile.
- Touch targets: at least 44×44px.

### Radii, shadows, and surfaces

- Control radius: 12px (`rounded-control`).
- Input radius: 16px (`rounded-input`).
- Card radius: 20px (`rounded-card`).
- Hero surface radius: 24px (`rounded-hero`).
- Chip radius: pill (`rounded-full`).
- Level 1 shadow: `0 1px 3px rgba(6,19,38,.06), 0 1px 2px rgba(6,19,38,.04)` (`shadow-level-1`).
- Level 2 shadow: `0 10px 30px rgba(6,19,38,.10)` (`shadow-level-2`).
- Level 3 shadow: `0 20px 60px rgba(0,0,0,.14)` (`shadow-level-3`) for the conversational hero and prompt box.

Prefer whitespace and joined surfaces over many floating cards. Hairlines are internal
dividers, not outlines around every datum.

### Token reference and Tailwind utilities

Components must use the standardized Tailwind utilities defined in `@theme inline` in `globals.css`:

| Category | CSS Token / Value | Tailwind Utility | Notes |
|---|---|---|---|
| Radius | `--radius-control` (12px) | `rounded-control` | Buttons, navigation CTA, small controls |
| Radius | `--radius-input` (16px) | `rounded-input` | Text inputs, search fields |
| Radius | `--radius-card` (20px) | `rounded-card` | Content cards, gallery items, fragments |
| Radius | `--radius-hero` (24px) | `rounded-hero` | Conversational travel box container |
| Shadow | `--shadow-level-1` | `shadow-level-1` | Resting cards, timetable items, submit button |
| Shadow | `--shadow-level-2` | `shadow-level-2` | Hovered cards, raised surfaces |
| Shadow | `--shadow-level-3` | `shadow-level-3` | Conversational prompt box |
| Easing | `--ease-out-quint` (`cubic-bezier(.22, 1, .36, 1)`) | `ease-out-quint` | House easing curve for all state transitions |
| Animation | `glow-drift 22s ease-in-out infinite alternate` | `animate-glow-drift` | Ambient radial hero glow drift |
| Animation | `mic-pulse 1.8s var(--ease-out-quint) infinite` | `animate-mic-pulse` | Recording mic saffron halo pulse |
| Animation | `fade-rise 500ms var(--ease-out-quint) both` | `animate-fade-rise` | Hero CSS entrance (0/80/160/260ms staggered) |
| Typography | `clamp(2.5rem, 5.6vw, 4.5rem)` | `text-display` | Hero display headline |
| Typography | `clamp(1.75rem, 3vw, 2.25rem)` | `text-h2` | Section titles |
| Color | `--color-signal-blue` (`#265BB4`) | `bg-signal` | Hero ambient glow only |

> **Duration note:** Tailwind v4 does not support a `@theme` namespace for transition durations. The CSS tokens `--duration-instant: 150ms`, `--duration-state: 200ms`, and `--duration-entrance: 500ms` are declared in `:root`, but components use the literal Tailwind utilities `duration-150`, `duration-200`, and `duration-500`.

### Hero glow gradient and keyframes

- **Hero glow gradient:** `--gradient-hero-glow: radial-gradient(circle at 50% 100%, rgba(255,122,0,.18), transparent 38%), radial-gradient(circle at 15% 65%, rgba(38,91,180,.28), transparent 40%)`
- **Keyframes:**
  - `glow-drift`: `0% { transform: translate3d(0,0,0) scale(1); } 50% { transform: translate3d(1.5%,-1%,0) scale(1.04); } 100% { transform: translate3d(-1%,.5%,0) scale(.98); }`
  - `mic-pulse`: `0%, 100% { box-shadow: 0 0 0 0 rgba(255,122,0,.45); } 50% { box-shadow: 0 0 0 8px rgba(255,122,0,0); }`
  - `fade-rise`: `from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; }`

## 5. Core components

### Brand and navigation

The mark is a white rounded square containing `10`, paired with the Platform 10 wordmark
and “Fair Tatkal. On time.” Desktop marketing navigation shows only destinations that
exist. Mobile navigation may condense but must keep language, login, and the primary CTA
reachable with 44px targets. CTA uses `rounded-control` (12px).

### Conversational travel box

- Container: up to 1140px wide, ~290px high, `rounded-hero` (24px radius), `border border-white/70 bg-surface/95 shadow-level-3`.
- Language hint at 14px; prompt textarea at 22px (`text-[22px]`); visible label/accessible name.
- Mic button is 44×44px (`size-11 rounded-full`). While listening, uses `border-saffron text-saffron motion-safe:animate-mic-pulse`.
- Submit button is a 52×52px circle (`size-[52px] rounded-full bg-rail text-chrome shadow-level-1 transition-[transform,box-shadow,background-color] duration-150 ease-out-quint hover:bg-rail-control hover:shadow-level-2`), with the arrow nudging 2px on hover (`hover:[&_svg]:translate-x-0.5`).
- Example chips: 36px high (`h-9 rounded-full border border-hairline bg-surface px-3.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-rail hover:bg-canvas`). Footer wraps on desktop and scrolls horizontally on mobile (`flex-nowrap overflow-x-auto snap-x [scrollbar-width:none] sm:flex-wrap`).
- The passenger selector is functional for 1–4 people. Disabled decorative controls are banned.
- Enter submits; Shift+Enter creates a newline; pending state is announced with `aria-busy`.

The composer variant is compact and shares behavior, focus, and feedback without copying
the hero's scale.

### Buttons and chips

- Marketing primary: saffron fill with accessible navy foreground.
- Product primary: navy fill with white foreground.
- Race primary: saffron fill, one per view.
- Secondary: slate-100 fill, no decorative outline.
- Ghost: transparent with a visible hover/focus state.
- Press feedback may translate by 1px; it must not shift surrounding layout.
- Chips are understated, 36–44px high, and communicate selected state with more than color.

### Data surfaces

Retain outcome tabs, the seven-day Signal Strip, honest progress streams, freshness labels,
availability labels, armed state, and the reservation chart. Restyle them with the v4
tokens while preserving their data meaning and interaction contracts.

## 6. Landing composition

### Section anatomy

Every below-fold landing section conforms to a standardized three-part hierarchy:

1. **`Section`** (`id?`, `ariaLabel?`, `className?`, `children`)
   Base layout container in `frontend/src/components/landing/Section.tsx`. Enforces consistent rhythm and hairline separation via `border-t border-hairline py-16 sm:py-24` (the first section after the trust strip uses `border-t-0`).
2. **`SectionHeader`** (`eyebrow`, `title`, `lead?`, `aside?`, `compact?`, `className?`)
   Shared 12-column responsive header grid in `frontend/src/components/landing/SectionHeader.tsx`. Eyebrow features a saffron dash (`h-px w-3 bg-saffron`) with 12px uppercase tracking. Title renders at `text-h2 font-semibold tracking-[-0.02em] text-ink`. Supports an optional lead paragraph (`max-w-[700px] text-lg text-muted`) and an optional right-aligned `aside` slot (`lg:col-span-5 lg:justify-self-end`, or `lg:col-span-8` when `compact`).
3. **`Reveal`** (`children`, `className?`, `delay?`, `as?`: `"div" | "li" | "article"`)
   Client component leaf in `frontend/src/components/motion/Reveal.tsx` applying scroll-triggered fade-and-rise entrance (`whileInView="visible"`, `viewport={{ once: true, margin: "-10% 0px" }}`). Automatically collapses to a plain element when `prefers-reduced-motion` is active. Allows parent sections (e.g. PlanGallery, HowItWorks, HonestyBlock) to remain server components.

### Section order

1. **Hero (`LandingHero`)**:
   Full-bleed night platform (`bg-night text-chrome`), nav + hero ≤ 800px on 1280×900 desktop so the trust strip peeks. Centered column (badge → h1 → subtitle → prompt box) animated via pure CSS entrance (`animate-fade-rise` with 0/80/160/260ms delays, no JS hydration dependency). Headline uses `text-display font-[650] leading-[0.98] tracking-[-0.03em]` with saffron emphasis on "10:00." via the `{time}` placeholder. Background combines hero artwork at 25% opacity with dual radial glow underlay (`--gradient-hero-glow`) and two ambient drift blobs (`animate-glow-drift`).
2. **Trust strip (`TrustStrip`)**:
   Unboxed on light canvas directly below the hero (`mx-auto grid max-w-[1280px] py-6 sm:grid-cols-3 sm:divide-x divide-hairline`). Three proof items with 22px saffron Lucide icons (ShieldCheck, Zap, Clock3) and 16px/600 `text-ink` copy, separated by hairline dividers (no cells or white cards). Stacks vertically with `divide-y` on mobile.
3. **Language band (`LanguageStrip`)**:
   One-line trilingual proof row. Left column (`lg:col-span-4`) hosts `SectionHeader(compact)` ("Three languages, one clear plan" · "Ask in the language you use"). Right column (`lg:col-span-8`) renders a single horizontal row (`[EN] English · "Delhi to Patna, sleeper, tomorrow" → NDLS · PNBE · SL · Tomorrow`) cross-fading via `fadeSlideX` every 4s. Pauses on hover and when document is hidden (`visibilitychange`). Three clickable dot indicators provide 44px hit areas. Under reduced motion, renders three static rows in `divide-y` without rotation.
4. **How it works (`HowItWorks`)**:
   Three-step rail using `Section id="how"` and `SectionHeader`. A vertical hairline connector (`before:w-px before:bg-hairline`) links steps 1 and 2. Mini fragments sit inside `rounded-card border border-hairline bg-surface p-4 shadow-level-1`. Each step is wrapped in `<Reveal delay={i * 0.08}>`.
5. **Gallery (`PlanGallery`) with live demand aside**:
   Symmetric four-up gallery (4-up on desktop `lg:grid-cols-4`, 2-up on tablet `sm:grid-cols-2`, horizontal snap-scroll on mobile `overflow-x-auto snap-x`). Replaces the v3 asymmetric bento. The live demand pill (`DemandStat`, live green dot + tabular count) is integrated directly into the `SectionHeader` aside slot. Card anatomy: mono train number + `ArrowUpRight` (nudges 2px on hover `translate-x-0.5 -translate-y-0.5`), bold train name, timetable row with dep/arr times, station codes, horizontal hairline rail, duration label (`${h}h ${m}m`), and `+1` day marker when arrival is next day. Bottom meta row includes class chip, optional voice pill, and muted illustrative tag. Hover lifts card with `shadow-level-2`. A footnote disclaimer under the grid clarifies fixture data and non-implied availability. Each card wrapped in `<Reveal delay={i * 0.06}>`.
6. **Honesty block (`HonestyBlock`)**:
   Single joined composition (`rounded-card shadow-level-1`) distinguishing real vs simulated features, wrapped in `<Reveal>`.
7. **Footer (`LandingFooter`)**:
   Chrome finish, i18n copy, linking only to existing routes.

## 7. Application layouts

- Planner: 8/4 desktop grid for conversation/results and sticky plan; collapsible plan bar
  above the composer on mobile.
- Plans and Quick mode: wide route-first cards and one primary action per surface.
- Race: focused center column; no data entry; saffron is reserved for the T-0 payment action.
- PNR/waitlist: strong route and status hierarchy, readable on narrow screens.
- Ops: 1280px dense grid, joined metric boards, no marketing illustration.

All key screens are deep-linkable. Back navigation preserves URL state, prompt state, and
the current plan.

## 8. Motion and accessibility

### Shared motion module (`frontend/src/lib/motion.ts`)

All motion constants and variants are centralized at module level (React Compiler friendly):

- `HOUSE_SPRING`: `Transition = { type: "spring", stiffness: 100, damping: 20 }` (standard house spring).
- `EASE_OUT_QUINT`: `[0.22, 1, 0.36, 1] as const` (quintic ease-out curve).
- `DURATIONS`: `{ instant: 0.15, state: 0.2, entrance: 0.5 }` (150ms micro, 200ms state, 500ms entrance).
- `fadeRise`: `Variants` for entrance animation (`hidden: { opacity: 0, y: 16 }` → `visible: (delay = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE_OUT_QUINT, delay } })`).
- `fadeSlideX`: `Variants` for horizontal slide/fade transitions (`enter: { opacity: 0, x: 12 }`, `center: { opacity: 1, x: 0 }`, `exit: { opacity: 0, x: -12 }`, 200ms).
- `createStagger`: helper generating container stagger variants (`staggerChildren`, `delayChildren`).

### Scroll reveals (`frontend/src/components/motion/Reveal.tsx`)

- Client component leaf (`"use client"`) accepting `{ children, className?, delay?, as?: "div" | "li" | "article" }`.
- Activates on viewport entrance: `whileInView="visible"`, `viewport={{ once: true, margin: "-10% 0px" }}`.
- Collapses to a plain HTML element when `useReducedMotion()` returns true.

### Hero entrance and ambient glow

- **Hero CSS entrance:** pure CSS keyframe animation (`animate-fade-rise`) with staggered inline `animation-delay` (0ms badge, 80ms h1, 160ms subtitle, 260ms prompt box). Zero hydration dependency and LCP-safe.
- **Ambient glow drift:** at most 2 blurred radial blobs over `--gradient-hero-glow`. Driven by `animate-glow-drift` (22s ease-in-out infinite alternate). Only animates `transform` with `will-change-transform` and `pointer-events-none`. The secondary blue blob is `hidden sm:block` to conserve mobile GPU resources.
- **Mic halo:** listening state on the prompt mic triggers `animate-mic-pulse` (1.8s `var(--ease-out-quint)` infinite box-shadow expansion).

### Accessibility invariants

- `prefers-reduced-motion` collapses all pulses, cascades, springs, and drift keyframes.
- Between 09:59:55 and booking submission, nothing animates except the server clock and honest progress stream.
- Normal text contrast is at least 4.5:1; large text and UI graphics at least 3:1.
- Focus is always visible, with saffron plus a contrasting offset on navy.
- Icon-only controls require names; forms keep visible labels and inline recovery.
- Touch targets: minimum 44×44px across all clickable elements (including language rotation dots).
- Mobile supports 200% text zoom without clipping or horizontal page scroll.

## 9. Product invariants

- The planner is read-only: it cannot book, arm, pay, save, or touch the wallet.
- Tomorrow-only and ask-never-guess remain enforced in code.
- The Sarvam key stays server-only; the booking path never depends on AI or speech.
- Server time is authoritative. Intent survives authentication.
- Availability is automatic; filters start off; controls must work or not render.
- No real passenger PII, Aadhaar number, UIDAI call, or real payment gateway.

## 10. Banned patterns

Pure black; purple/neon/rainbow gradients; gradient text; emoji icons; mixed icon families;
mono sprawl; excessive uppercase labels; outline-everything; circular spinners; dead controls;
preselected filters; decorative semantic colors; fabricated metrics; copied IRCTC artwork;
branded train imagery; sponsored/cross-sell UI; motion without reduced-motion handling;
raw component hex values; page-specific spacing and shadow inventions;
page-local variants/springs (use `lib/motion.ts`);
arbitrary `rounded-[var(--…)]` or `shadow-[var(--…)]` when a utility exists.
