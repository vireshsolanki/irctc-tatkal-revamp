# Design System v4.1 — rolled out to every screen (2026-09-06)

> Visual source of truth, dated 2026-09-06. The design system is now rolled out across all screens:
> landing, planner, race, plans, PNR, quick mode, ops, and waitlist. `DESIGN_new.md` is inspiration;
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
- **Mono:** JetBrains Mono (`font-mono`), restricted to clocks, PNRs, freshness/token timestamps, and timetable train numbers and departure/arrival times in PlanGallery.
- Set the nearest page region's `lang` attribute when language changes.

### Key type applications

- **Hero headline:** `text-display font-[650] leading-[0.98] tracking-[-0.03em]`, `max-w-[1000px]`, weight 650, wraps to two lines at 1280. Nav + hero measured 729 px at 1280×900 (well within the ≤ 800 px budget so the trust strip peeks above the fold). Only "10:00." is saffron, rendered through the `{time}` placeholder (`split("{time}")`), never through brittle substring matching.
- **Section titles:** `text-h2 font-semibold tracking-[-0.02em] text-ink` (standard); compact title renders at `text-2xl lg:text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] text-ink`.
- **Section eyebrow:** 12px (`text-xs`), font-weight 500 (`font-medium`), uppercase, `tracking-[.14em]`, muted color (`text-muted`), accompanied by a saffron leading dash (`h-px w-3 bg-saffron`), with `min-w-0 break-words` (and whitespace-nowrap protection where appropriate).

### Scale

- Display: `text-display` (`clamp(2.5rem, 5.6vw, 4.25rem)` / 68px max), 650, line-height 0.98, tracking -0.03em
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
| Typography | `clamp(2.5rem, 5.6vw, 4.25rem)` (68px max) | `text-display` | Hero display headline |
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

### Chrome and navigation

The mark is a white rounded square containing `10`, paired with the Platform 10 wordmark
and “Fair Tatkal. On time.” Header navigation splits into two distinct components:

- **`MarketingHeader`** (landing only): Transparent, hero-integrated nav over night platform artwork. Houses brand mark, language selector, and navigation CTAs.
- **`AppHeader`** (all application screens): Solid navy chrome (`bg-rail text-chrome border-b border-chrome/10 shrink-0 z-20`) enforcing standard 64px height (`min-h-16`).
  - Props:
    - `epoch: number` — authoritative server timestamp fed to `<Clock>` (desktop) and compact `<time>` (mobile).
    - `backHref?: string` — optional route for the back affordance (44×44px hit target, `rounded-control`, `text-chrome-muted hover:bg-rail-control hover:text-chrome focus-visible:ring-chrome`). Passed as `"/"` on the planner screen, `"/plans"` on race and PNR screens; omitted on the plans home (`/plans`).
    - `backLabel?: string` — accessible `aria-label` for the back link (defaults to `"Back"`).
    - `subtitle?: string` — contextual breadcrumb/subtitle (e.g. `"Platform 10 AI"`, train name) shown on `sm+` with a hairline separator (`border-l border-chrome/15 pl-4 text-xs font-medium text-chrome-muted`).
    - `showLanguage?: boolean` — when `true`, renders `<LanguagePill>` (passed on conversational screens like `/planner/[sessionId]`; omitted on race/plans/PNR).
    - `rightSlot?: ReactNode` — custom action slot placed to the left of the language pill/clock/login (e.g. the saffron "Plan a journey" button on `/plans`).

#### Container and content column rules

- **Global container rule:** Every screen centers its content in a shared max-width wrapper: `mx-auto w-full max-w-[1280px] px-5 sm:px-8`.
- **Content column widths per screen:**
  - **Planner (`/planner/[sessionId]`):** 7/5 responsive grid (`lg:grid lg:grid-cols-12 lg:gap-8` — 7 columns for conversation thread and pinned composer, 5 columns for desktop sticky plan aside).
  - **Race (`/race/[planId]`) & PNR (`/pnr/[id]`):** Centered single column `max-w-3xl`.
  - **Plans (`/plans`):** Centered single column `max-w-2xl`.
  - **Ops (`/ops`):** Full-width 1280px grid (`max-w-[1280px]` dense dashboard).

### Conversational travel box

- Container: up to 1140px wide, ~290px high, `rounded-hero` (24px radius), `border border-white/70 bg-surface/95 shadow-level-3`. Hero elements carry `motion-safe:animate-fade-rise motion-reduce:opacity-100 motion-reduce:transform-none` with staggered animation delays (0ms badge, 80ms h1, 160ms subtitle, 260ms prompt container).
- Language hint at 14px; prompt textarea at 22px on sm+ (`text-xl sm:text-[22px]`); accessible name via `aria-labelledby` linking to the hint or `aria-label`.
- Mic button is 44×44px (`min-h-11 min-w-11 rounded-full border`). While listening, uses `border-saffron bg-surface text-saffron motion-safe:animate-mic-pulse` with a `Square` stop icon, 5-bar live level indicator (`h-1` to `h-5`), and screen-reader status announcer (`#voice-status` with `aria-live="polite"`).
- Submit button is a 52×52px circle in hero (`size-[52px] rounded-full bg-rail text-chrome shadow-level-1 transition-[transform,box-shadow,background-color] duration-150 ease-out-quint hover:bg-rail-control hover:shadow-level-2`), with the arrow nudging 2px on hover (`hover:[&_svg]:translate-x-0.5`), disabled when input is empty or submitting. (Composer variant uses `min-h-11 min-w-11`). Focus-visible rings use saffron (`focus-visible:ring-saffron`).
- Example chips: 36px visual height on sm+ (`sm:h-9`), with minimum ≥ 44px touch targets on mobile/touch (`min-h-11` and touch pseudo-element padding `before:absolute before:-inset-y-1 before:inset-x-0`). Focus-visible rings use saffron on light surfaces (`focus-visible:ring-saffron`). The chips footer is keyboard-focusable (`tabIndex={0}`) with an accessible label (`landing.tryExample`), scrolling horizontally on mobile (`flex-nowrap overflow-x-auto [scrollbar-width:none]`) and wrapping on sm+ (`sm:flex-wrap sm:overflow-visible`).
- The passenger selector is functional for 1–4 people. Disabled decorative controls are banned.
- Enter submits; Shift+Enter creates a newline; pending state is announced with `aria-busy`.

The composer variant is compact and shares behavior, focus, and feedback without copying
the hero's scale.

### Primitives: Buttons, chips, and skeletons

- **`Button` (`components/Button.tsx`):**
  - **Tones:**
    - `primary`: Navy fill with white text (`bg-rail text-chrome hover:bg-rail-control shadow-level-1`). Used for routine product actions.
    - `race`: Saffron fill with navy text (`bg-saffron text-rail hover:bg-saffron-hover shadow-level-1`). Strictly reserved for the single T-0 payment action on `/race` and `Save & arm` in `PlanPanel`.
    - `secondary`: Light border and surface (`border border-hairline bg-surface text-ink hover:border-rail hover:bg-canvas`).
  - **Sizes:**
    - `sm`: `min-h-9 px-3.5 py-1.5 text-xs` (sub-actions, "Backup", "+ New plan").
    - `md` (default): `min-h-11 px-5 py-3 text-sm` (standard 44px touch target).
    - `lg`: `min-h-12 px-6 py-3.5 text-base`.
  - **`pill?: boolean` prop:** Standardizes pill geometry (`rounded-full`) vs default control geometry (`rounded-control`, 12px). Eliminates arbitrary `!rounded-full` Tailwind overrides across cards (e.g. "Book Tatkal" and "Backup" pills in `TrainCard`).
  - Interactive states: `active:translate-y-px` press feedback, `focus-visible:ring-2 focus-visible:ring-saffron` (chrome on dark), `disabled:cursor-not-allowed disabled:opacity-50`.

- **`Chip` (`components/Chip.tsx`):**
  - Guaranteed 44px hit area on touch devices (`min-h-11` with `before:absolute before:inset-x-0 before:-inset-y-1` touch pseudo-element), compact `sm:min-h-0 sm:h-9` on desktop.
  - Selected state: `border-rail bg-rail text-chrome shadow-level-1` with explicit `×` dismissal marker (`aria-pressed={true}`).
  - Unselected state: `border-hairline bg-surface text-ink hover:border-rail hover:bg-canvas`.

- **`Skeleton` (`components/Skeleton.tsx`):**
  - Universal layout placeholder: `motion-safe:animate-pulse rounded-control bg-hairline/70`.
  - Automatically collapses to a static placeholder under `prefers-reduced-motion` via `motion-safe:`. Bare `animate-pulse` is forbidden.

### Data surfaces

Retain outcome tabs, the seven-day Signal Strip, honest progress streams, freshness labels,
availability labels, armed state, and the reservation chart. Restyle them with the v4
tokens while preserving their data meaning and interaction contracts.

## 6. Landing composition

### Section anatomy

Every below-fold landing section conforms to a standardized three-part hierarchy:

1. **`Section`** (`id?`, `ariaLabel?`, `"aria-label"?`, `className?`, `children`)
   Base layout container in `frontend/src/components/landing/Section.tsx`. Enforces consistent rhythm and hairline separation via `border-t border-hairline py-16 sm:py-24`. Never renders an empty `aria-label` attribute (uses conditional attribute spread `{...(label ? { "aria-label": label } : {})}`).
2. **`SectionHeader`** (`eyebrow`, `title`, `lead?`, `aside?`, `compact?`, `className?`)
   Shared 12-column responsive header grid in `frontend/src/components/landing/SectionHeader.tsx`. Eyebrow features a saffron dash (`h-px w-3 bg-saffron`) with 12px uppercase tracking (`tracking-[.14em]`) and `min-w-0 break-words`. Standard layout splits 7/5 columns (`lg:col-span-7` / `lg:col-span-5 lg:justify-self-end`), with title rendering at `text-h2 font-semibold tracking-[-0.02em] text-ink` and optional lead paragraph (`max-w-[700px] text-lg text-muted`). Compact variant (`compact=true`) splits 4/8 columns (`lg:col-span-4` / `lg:col-span-8`), with compact title rendering at `text-2xl lg:text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] text-ink`. Incorporates defensive `min-w-0` and `break-words` protections across container, title, lead, and aside columns to prevent layout overflow with long Hindi or Gujarati copy. The `aside` slot is used for the interactive language example row in `LanguageStrip` (compact) and for the live `DemandStat` pill in `PlanGallery` (standard).
3. **`Reveal`** (`children: ReactNode`, `className?: string`, `delay?: number`, `as?: "div" | "li" | "article"`)
   Client component leaf (`"use client"`) in `frontend/src/components/motion/Reveal.tsx` applying scroll-triggered fade-and-rise entrance (`initial="hidden"`, `whileInView="visible"`, `viewport={{ once: true, margin: "-10% 0px" }}`). Per-item animation delay (in seconds, default 0) flows through Framer Motion's `custom={delay ?? 0}` prop into the `fadeRise.visible(delay)` function variant in `lib/motion.ts`. Dynamically renders the semantic tag specified by `as` (`motion.div`, `motion.li`, or `motion.article`, defaulting to `"div"`). When `useReducedMotion()` returns true, completely bypasses Framer Motion and renders a plain semantic element (`const Component = as; return <Component className={className}>{children}</Component>`) with zero animation styles.

### Section order

The landing page enforces a strict landmark and heading hierarchy (`h1` → `h2` → `h3`), wrapped inside a root `<main data-ready="true">` landmark:

1. **Hero (`LandingHero`)**:
   Full-bleed night platform (`bg-night text-chrome`). The entire landing page content—the hero `<section>` (containing `HeroArt`, `MarketingHeader`, and the centered hero column) plus the below-fold container `div`—is wrapped in `<main data-ready="true">`. Nav + hero measured at 729 px at 1280×900 desktop (well within the ≤ 800 px budget so the trust strip peeks above the fold). Heading hierarchy begins here with `h1` (`max-w-[1000px] text-display font-[650] leading-[0.98] tracking-[-0.03em] text-chrome`, wraps to two lines at 1280px) with saffron emphasis strictly on "10:00." via the `{time}` placeholder (`split("{time}")`). All hero elements (`badge`, `h1`, `subheadline`, `#plan` prompt box) animate via CSS keyframe `animate-fade-rise` with staggered delays (0ms, 80ms, 160ms, 260ms), and each carries `motion-safe:animate-fade-rise motion-reduce:opacity-100 motion-reduce:transform-none` for instant reduced-motion fallback. Background combines decorative hero artwork at 25% opacity with dual radial glow underlay (`--gradient-hero-glow`) and two ambient drift blobs (`animate-glow-drift`).
2. **Trust strip (`TrustStrip`)**:
   Unboxed on light canvas directly below the hero (`section` with `aria-label="Why Platform 10"`, `mx-auto grid max-w-[1280px] py-6 divide-y divide-hairline sm:grid-cols-3 sm:divide-x sm:divide-y-0`). Three proof items with 22px saffron Lucide icons (ShieldCheck, Zap, Clock3) and 16px font-semibold `text-ink` copy with `min-w-0 break-words`. Stacks vertically with hairline dividers on mobile.
3. **Language band (`LanguageStrip`)**:
   One-line trilingual proof row inside `Section` with `SectionHeader(compact)` (splits 4/8 columns). Rotates between EN, GU, and HI examples every 4 seconds (`4000ms`) via `fadeSlideX`. Rotation automatically pauses on hover (`onMouseEnter`/`onMouseLeave`), focus (`onFocus`/`onBlur`), hidden tab (`visibilitychange` / `document.hidden`), and under test automation (`typeof navigator !== "undefined" && navigator.webdriver === true`). The active example row is keyboard-focusable (`tabIndex={0}`) with an accessible label (`aria-label`). Language label (`English`, `ગુજરાતી`, `हिंदी`) is hidden below 2xl (`hidden 2xl:inline`). Dot indicators are structured as a `role="group"` (labeled with the section title) of `aria-pressed` buttons (not a tablist) with minimum 44px hit areas (`min-h-11 min-w-11`). Under `prefers-reduced-motion`: collapses to three static rows separated by `divide-y divide-hairline`, each keyboard-focusable (`tabIndex={0}`) with an accessible label, without rotation.
4. **How it works (`HowItWorks`)**:
   Three-step rail using `Section id="how"` and `SectionHeader` (`h2`). Step titles render as `h3` (`break-words text-xl font-semibold tracking-tight text-ink`), preserving strict heading order. A vertical hairline rail connector (`before:w-px before:bg-hairline` on `sm+`) links steps 1 and 2. Step fragments sit inside `rounded-card border border-hairline bg-surface p-4 shadow-level-1`. Each step is wrapped in `<Reveal as="li" delay={index * 0.08}>`.
5. **Gallery (`PlanGallery`) with live demand aside**:
   Symmetric four-up gallery inside `Section` with `SectionHeader` (`h2`), with cards using `h3` (`break-words text-lg font-semibold tracking-tight text-ink`). 4-up on desktop (`lg:grid-cols-4`), 2-up on tablet (`sm:grid-cols-2`), horizontal snap-scroll on mobile (`flex snap-x snap-mandatory overflow-x-auto -mx-5 px-5`). The mobile snap-scroller container is keyboard-focusable (`tabIndex={0}`) with an accessible `aria-label` matching the gallery title. Header `aside` slot hosts the live demand counter pill (`DemandStat`, live green dot `bg-clear`, tabular count formatted with `toLocaleString("en-IN")`, `aria-live="polite"`). Card anatomy: mono train number (`font-mono text-xs tabular-nums text-muted`) + `ArrowUpRight` (nudges 2px on hover), bold train name (`h3`), timetable row with departure and arrival times formatted as `font-mono text-xl font-semibold tabular-nums text-ink`, station codes, horizontal hairline rail, duration label formatted as `text-[11px] whitespace-nowrap` (`${Math.floor(durationMin / 60)}h ${durationMin % 60}m`), and next-day marker rendered as `+1` (`whitespace-nowrap text-[10px] font-semibold text-saffron`) with an `aria-label` (`landing.gallery.nextDay`). Schedule parsing is NaN-safe (regex validation on departure/arrival times, `Number.isFinite(durationMin)`); missing or invalid train schedules display `"--"` duration and omit the next-day marker. Bottom meta row includes class chip, optional voice pill, and muted illustrative tag. Hover lifts card with `shadow-level-2`. Footnote disclaimer under the grid clarifies fixture data and non-implied availability. Each card wrapped in `<Reveal delay={index * 0.06}>`.
6. **Honesty block (`HonestyBlock`)**:
   Single joined composition (`rounded-card border border-hairline bg-surface shadow-level-1 sm:grid sm:grid-cols-2 sm:divide-x sm:divide-hairline`) inside `Section id="honesty"` and `SectionHeader` (`h2`). Disclosures use `h3` titles. Distinguishes real features (navy accent) vs simulated features (saffron accent), wrapped in `<Reveal>`.
7. **Footer (`LandingFooter`)**:
   Placed outside `<main>`, with navy chrome finish (`bg-rail text-chrome`), saffron top hairline (`h-px bg-saffron`), and i18n copy. Links only to existing routes (`/plans`, `/ops`), using `focus-visible:ring-chrome`. Brand mark features Platform 10 with yellow `10` (`text-board`).

## 7. App shell and application layouts

### App shell (`components/planner/PlannerLayout.tsx`)

The planner implements a strict viewport-height flex chain that locks window scrolling and isolates overflow to designated regions:

- **Flex chain hierarchy:**
  - Root: `<main data-ready="true" className="flex h-[100dvh] min-h-0 flex-col bg-canvas">`.
  - Chrome: `AppHeader` sits pinned as the top flex item (`shrink-0 z-20`).
  - Body container: `mx-auto flex w-full max-w-[1280px] flex-1 min-h-0 flex-col px-5 sm:px-8 lg:grid lg:grid-cols-12 lg:gap-8` animated with 200ms `fadeRise`.
  - Primary conversation column (`lg:col-span-7`): `flex min-h-0 flex-1 flex-col`. Houses the `ThreadViewport`, mobile plan summary bar, and pinned composer.
  - Pinned composer: `<div className="shrink-0 pt-3 pb-4">{composer}</div>` renders as a fixed sibling at the base of the conversation column, never pushed out of the viewport.
  - Desktop plan aside (`lg:col-span-5`): `<aside className="hidden min-h-0 lg:col-span-5 lg:block lg:overflow-y-auto lg:py-6">{plan}</aside>` with independent vertical scrolling.

### Thread viewport contract (`components/planner/ThreadViewport.tsx`)

- **Container accessibility:** Root scroller renders with `role="log"`, `aria-label={t("planner.threadLabel")}`, and `[scrollbar-gutter:stable]`.
- **Stick-to-bottom logic:**
  - Measures `scrollHeight - scrollTop - clientHeight < 96` (96 px threshold).
  - Auto-follow activates whenever new tokens or parts stream in (tracked via `followKey = "${messages.length}:${parts.length}:${pending}"`).
  - When stuck, automatically scrolls to bottom: uses `behavior: "smooth"` under standard motion, and `behavior: "auto"` under `prefers-reduced-motion`.
  - On initial mount, immediately executes `scrollTo({ top: scrollHeight, behavior: "auto" })`.
- **Jump to latest pill (`JumpPill`):**
  - When the user scrolls up past 96 px (`stuck === false`), auto-follow suspends and the floating "Jump to latest" button appears at `sticky bottom-3 left-1/2 -translate-x-1/2 z-10`.
  - Animated with the `pill` motion variants (`useEnter(pill)`).
  - Clicking the pill restores `stuck = true`, hides the pill, and scrolls smoothly (or instantly if reduced motion is enabled) to the latest message.

### Mobile plan summary bar and sheet (`components/planner/PlanSheet.tsx`)

- **Summary bar:** Collapsible bar rendered on mobile (`<div className="shrink-0 pt-2 lg:hidden">`) above the composer. Features a 44px touch target (`min-h-11 rounded-card border border-hairline bg-surface px-4 shadow-level-1`), displaying the active train/class proposal or "No train picked yet", with a `ChevronUp` affordance.
- **`PlanSheet` modal contract:**
  - Bottom sheet dialog rendered within `<AnimatePresence initial={reduced ? false : undefined}>`.
  - Animated with the `sheet` motion variants: slides from `y: "100%"` to `0` with `HOUSE_SPRING`, and exits with `y: "100%"` over 200ms `EASE_OUT_QUINT`.
  - Backdrop: `fixed inset-0 z-40 bg-night/40` with 150ms opacity fade, clicking outside triggers dismiss.
  - Dialog container: `fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-hero bg-surface p-5 shadow-level-3` with `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`.
  - Body scroll lock: Sets `document.body.style.overflow = "hidden"` on open, restoring previous overflow style upon unmount.
  - Focus return and keyboard trap: Captures active element before opening; returns focus to the trigger button upon dismissal via `requestAnimationFrame`. Closes on `Escape` keypress.

### Handoff and Suspense rule

The Suspense fallback is the shell itself (`PlannerShellFallback`), the first real render must match it pixel for pixel; the landing prompt box shows the `sending` state during the session POST.
- While the session POST and route transition occur from `/`, the landing `PromptBox` displays disabled inputs and an active `sending` state.
- Upon navigation, `PlannerShellFallback` immediately mounts `<PlannerLayout>` with exact header, user query bubble, initial `ThinkingCard(phase="thinking", pending=true)`, disabled placeholder summary bar, and disabled prompt box. When the live or fixture host resolves, the layout matches without layout shift.

### Application layouts across routes

- **Planner (`/planner/[sessionId]`):** Viewport-height shell, 7/5 desktop grid for thread and sticky plan panel; mobile plan bar with `PlanSheet`.
- **Plans (`/plans`) and Quick mode (`/plan/new`):** Wide route-first cards centered in `max-w-2xl` with a single primary action per surface.
- **Race (`/race/[planId]`):** Focused center column `max-w-3xl`; zero data entry; saffron is reserved strictly for the T-0 payment action (`tone="race"`).
- **PNR (`/pnr/[id]`) & Waitlist (`/waitlist`):** Route-first hierarchy centered in `max-w-3xl` (PNR) or `max-w-[1280px]` (Waitlist board), readable on narrow screens.
- **Ops (`/ops`):** Full-width 1280px grid (`max-w-[1280px]`), joined metric boards, zero marketing illustration.

All key screens are deep-linkable. Back navigation preserves URL state, prompt state, and the current plan.

## 8. Motion and accessibility

### Shared motion module (`frontend/src/lib/motion.ts`)

All motion constants and variants are centralized at module level (React Compiler friendly):

- `HOUSE_SPRING`: `Transition = { type: "spring", stiffness: 100, damping: 20 }` (standard house spring).
- `EASE_OUT_QUINT`: `[0.22, 1, 0.36, 1] as const` (quintic ease-out curve).
- `DURATIONS`: `{ instant: 0.15, state: 0.2, entrance: 0.5 }` (150ms micro, 200ms state, 500ms entrance).
- `fadeRise`: `Variants` for entrance animation (`hidden: { opacity: 0, y: 16 }` → `visible: (delay = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE_OUT_QUINT, delay } })`). The per-item delay flows through Framer Motion's `custom` prop into this variant function.
- `fadeSlideX`: `Variants` for horizontal slide/fade transitions (`enter: { opacity: 0, x: 12 }`, `center: { opacity: 1, x: 0 }`, `exit: { opacity: 0, x: -12 }`, 200ms).
- `messageEnter`: `Variants` for chat bubbles and list items (`hidden: { opacity: 0, y: 8, scale: 0.98 }` → `visible: (delay = 0) => ({ opacity: 1, y: 0, scale: 1, transition: { duration: DURATIONS.state, ease: EASE_OUT_QUINT, delay } })`).
- `cardEnter`: `Variants` for cards and proposal tiles (`hidden: { opacity: 0, y: 12 }` → `visible: (delay = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE_OUT_QUINT, delay } })`).
- `sheet`: `Variants` for mobile modal bottom sheets (`hidden: { opacity: 0, y: "100%" }` → `visible: { opacity: 1, y: 0, transition: HOUSE_SPRING }`, `exit: { opacity: 0, y: "100%", transition: { duration: DURATIONS.state, ease: EASE_OUT_QUINT } }`).
- `pill`: `Variants` for floating status and jump pills (`hidden: { opacity: 0, scale: 0.9 }` → `visible: { opacity: 1, scale: 1, transition: { duration: DURATIONS.instant, ease: EASE_OUT_QUINT } }`, `exit: { opacity: 0, scale: 0.9, transition: { duration: DURATIONS.instant } }`).
- `useEnter(variants, delay)`: Helper hook (`frontend/src/lib/use-enter.ts`) returning `{ variants, initial: reduced ? false : "hidden", animate: "visible", custom: delay }` for spreading onto motion components with automatic reduced-motion handling.
- `createStagger(stagger, delay)`: Helper generating container stagger variants (`staggerChildren`, `delayChildren`).

#### Motion rules and streaming invariants

- **Streaming invariance rule:** "entrance on mount only, keyed by stable ids — never re-animate on streamed tokens, never `layout`-animate or remount a streaming text node". Messages, cards, and bubbles mount once using stable identifiers; token appends update content in place without re-triggering entrance animations.
- **Module-level stagger declarations:** Stagger constants live at module level (e.g. `const CANDIDATE_STAGGER = createStagger(0.06);` or `const LIST_STAGGER = createStagger(0.06);`) because of the React Compiler, preventing object re-allocation and memoization invalidation across renders.

### Scroll reveals (`frontend/src/components/motion/Reveal.tsx`)

- Client component leaf (`"use client"`) accepting `{ children, className?, delay?, as?: "div" | "li" | "article" }`:
  - `delay`: per-item animation delay in seconds (defaults to 0), passed to Framer Motion via `custom={delay ?? 0}` which feeds `fadeRise.visible(delay)`.
  - `as`: semantic HTML element tag (`"div" | "li" | "article"`, default `"div"`), mapped to `motion.div`, `motion.li`, or `motion.article`.
  - `className`: passed directly to the rendered component.
- Activates on viewport entrance: `initial="hidden"`, `whileInView="visible"`, `viewport={{ once: true, margin: "-10% 0px" }}`.
- Collapses to a plain semantic HTML element (`as`) without Framer Motion wrappers or animation properties when `useReducedMotion()` returns true.

### Hero entrance and ambient glow

- **Hero CSS entrance:** pure CSS keyframe animation (`animate-fade-rise`) with staggered inline `animation-delay` (0ms badge, 80ms h1, 160ms subtitle, 260ms prompt box). All hero elements carry `motion-safe:animate-fade-rise motion-reduce:opacity-100 motion-reduce:transform-none`, guaranteeing zero hydration dependency, LCP safety, and immediate rendering under reduced motion.
- **Ambient glow drift:** at most 2 blurred radial blobs over `--gradient-hero-glow`. Driven by `animate-glow-drift` (22s ease-in-out infinite alternate). Only animates `transform` with `will-change-transform` and `pointer-events-none`. The secondary blue blob is `hidden sm:block` to conserve mobile GPU resources.
- **Mic halo:** listening state on the prompt mic triggers `animate-mic-pulse` (1.8s `var(--ease-out-quint)` infinite box-shadow expansion).

### Accessibility invariants

- `prefers-reduced-motion` collapses all pulses, cascades, springs, and drift keyframes. `Reveal` renders plain elements, hero elements enforce `motion-reduce:opacity-100 motion-reduce:transform-none`, and `LanguageStrip` displays three static rows without auto-rotation.
- Between 09:59:55 and booking submission, nothing animates except the server clock and honest progress stream.
- Normal text contrast is at least 4.5:1; large text and UI graphics at least 3:1.
- Focus is always visible: saffron outline/ring (`outline: 2px solid var(--color-saffron)` or `focus-visible:ring-saffron`) on light surfaces; chrome ring (`focus-visible:ring-2 focus-visible:ring-chrome`) on navy surfaces (`MarketingHeader`, `LandingFooter`).
- Landmark and heading hierarchy: `<main data-ready="true">` wraps the whole page content (hero section + below-fold container); `Section` never renders an empty `aria-label`; heading order strictly follows `h1` → `h2` → `h3`.
- Icon-only controls require names; forms keep visible labels and inline recovery.
- Touch targets: minimum 44×44px across all clickable elements (including 44px language rotation dots and prompt chips with 36px visual on sm+ and ≥ 44px touch hit area).
- Keyboard-accessible scroll containers: mobile gallery snap-scroller, language strip active/static rows, and prompt chips footer all include `tabIndex={0}` and explicit `aria-label` attributes.
- Mobile supports 200% text zoom without clipping or horizontal page scroll.

## 9. Product invariants

- The planner is read-only: it cannot book, arm, pay, save, or touch the wallet.
- Tomorrow-only and ask-never-guess remain enforced in code.
- The Sarvam key stays server-only; the booking path never depends on AI or speech.
- Server time is authoritative. Intent survives authentication.
- Availability is automatic; filters start off; controls must work or not render.
- No real passenger PII, Aadhaar number, UIDAI call, or real payment gateway.

## 10. Banned patterns

- **Page-local springs & variants:** Banned; all motion configurations must come from `lib/motion.ts` (`HOUSE_SPRING`, `fadeRise`, `fadeSlideX`, `messageEnter`, `cardEnter`, `sheet`, `pill`, `createStagger`). Components that previously had page-local springs have migrated: `PayStream.tsx`, `RaceScreen.tsx`, `ThinkingCard.tsx`, `ToolChecklist.tsx`, and `PlanSheet.tsx` (via `sheet`). (Note: a legacy local spring remains in `PlanSetup.tsx`).
- **`!rounded-full` overrides on Button:** Banned; use the `pill` boolean prop on `Button` instead of forcing border radius with Tailwind `!important` utilities.
- **`rounded-2xl` and `rounded-xl` on surfaces:** Banned on v4 surfaces; use `rounded-card` (20px) for cards/dialogs and `rounded-control` (12px) for buttons and controls.
- **Bare `animate-pulse`:** Banned; all pulsing indicators or skeletons must use `motion-safe:animate-pulse` (or standard `Skeleton`), ensuring animations collapse cleanly under reduced motion. (Legacy un-prefixed instance in `LoginMenu.tsx`).
- **Other banned patterns:** Pure black; purple/neon/rainbow gradients; gradient text; emoji icons; mixed icon families; mono sprawl; excessive uppercase labels; outline-everything; circular spinners; dead controls; preselected filters; decorative semantic colors; fabricated metrics; copied IRCTC artwork; branded train imagery; sponsored/cross-sell UI; motion without reduced-motion handling; raw component hex values; page-specific spacing and shadow inventions; arbitrary `rounded-[var(--…)]` or `shadow-[var(--…)]` when a utility exists.

## 11. Tooling and verification

### Playwright capture harness (`frontend/tools/verify.mjs`, `verify-subset.mjs`)

Visual verification and automated screenshot capture use Playwright with explicit handling for scroll-triggered motion and full-height chat threads:

- **Configurable state height:** `states.json` entries accept an optional `height` property (e.g. `height: 1400` on conversational planner states), allowing the browser viewport to expand so long threads and side panels render completely without clipping.
- **Automated thread scrolling:** `verify.mjs` inspects for elements matching `[role="log"]` and executes `el.scrollTop = el.scrollHeight` followed by a 300ms settle pause (`await page.waitForTimeout(300)`), guaranteeing that the latest assistant reply and thinking state are scrolled into view in screenshots.
- **Viewport scrolling:** `verify.mjs` and `verify-subset.mjs` measure `document.documentElement.scrollHeight` and scroll through the page in viewport-height increments (`y += viewport.height`) with 120ms pauses, ensuring that Framer Motion `whileInView` reveals trigger across the entire page (otherwise below-fold content remains hidden at `opacity: 0`).
- **Scroll settle:** The script scrolls back to top (`window.scrollTo(0, 0)`) and pauses for 800ms (`await page.waitForTimeout(800)`) so all reveals and layout transitions settle before capturing full-page screenshots.
- **Reduced motion emulation:** Setting `VERIFY_REDUCED_MOTION=1` runs `page.emulateMedia({ reducedMotion: "reduce" })`, validating that keyframe animations, Framer Motion reveals, and auto-rotations collapse to static equivalents.
- **Scoped verification:** `tools/verify-subset.mjs <prefix>` allows targeting specific screen subsets (e.g. `node tools/verify-subset.mjs landing-`) without executing the entire verification matrix.

### Next.js developer overlays (`frontend/next.config.ts`)

- `devIndicators: false` is configured in `next.config.ts` to prevent the Next.js prerender / development activity indicator badge from corrupting visual regression screenshots.

### Verification checklists and copy audits

- **Landing checklist:** `frontend/checks/landing.md` tracks all 24 implementation requirements for the v4 landing design system (navigation height ≤ 800px, 44px touch targets, NaN-safe schedule parsing, i18n keys, `data-ready="true"` landmark, reduced-motion fallbacks). All boxes were verified and signed off as of 2026-09-05.
- **Copy review:** `docs/copy-review.md` maintains the i18n parity audit across English, Hindi, and Gujarati. The landing section keys are drafted and wired up across all three languages; Hindi and Gujarati copy remain subject to pending native review.
