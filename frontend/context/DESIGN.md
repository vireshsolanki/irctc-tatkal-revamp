# Design System v3: Platform 10 — Calm Before the Rush

> Frozen visual source of truth. This version replaces the v2 visual direction after
> human approval on 2026-09-04. `DESIGN_new.md` and `image copy 2.png` are inspiration;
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

Scale:

- Display XL: `clamp(3.5rem, 5vw, 4.5rem)`, 650, line-height .98
- Display L: `clamp(2.5rem, 4vw, 3.75rem)`, 650, line-height 1.02
- H1: `clamp(2.25rem, 3.4vw, 3rem)`, 650, line-height 1.05
- H2: `clamp(1.75rem, 2.4vw, 2.25rem)`, 600, line-height 1.1
- H3: 24px / 600 / 1.2
- Body L: 18px / 400 / 1.5
- Body: 16px / 400 / 1.5
- Body S: 14px / 450 / 1.45
- Caption: 12px / 500 / 1.4

Use tabular numerals for times, fares, positions, counters, and availability. Avoid
uppercase letterspaced microlabels except inside a compact train identity plate.

## 4. Grid, spacing, and shape

- Base spacing: 8px, with 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 80 / 96 / 128.
- Desktop container: 1280px, 32px gutters, 12 columns, 24px gaps.
- Tablet gutters: 24px. Mobile gutters: 20px.
- Navigation: 80px desktop, 64px mobile.
- Touch targets: at least 44×44px.
- Button radius: 12px; input: 16px; card: 20px; hero surface: 24px; chip: pill.
- Level 1: white surface, subtle hairline when separation is otherwise unclear.
- Level 2: `0 10px 30px rgba(6,19,38,.10)`.
- Level 3: `0 24px 72px rgba(0,0,0,.18)` for the conversational hero only.

Prefer whitespace and joined surfaces over many floating cards. Hairlines are internal
dividers, not outlines around every datum.

## 5. Core components

### Brand and navigation

The mark is a white rounded square containing `10`, paired with the Platform 10 wordmark
and “Fair Tatkal. On time.” Desktop marketing navigation shows only destinations that
exist. Mobile navigation may condense but must keep language, login, and the primary CTA
reachable with 44px targets.

### Conversational travel box

- Hero width up to 1140px, approximately 290px tall, white at high opacity.
- 24px radius and Level 3 shadow.
- Language hint at 14px; prompt at 20–22px; visible label/accessible name.
- Mic is 44px. Listening uses a saffron ring and restrained pulse.
- Submit is a 52px navy circle with a white arrow and 2px hover translation.
- Example journeys and the passenger selector live in an internally divided footer.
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
availability labels, armed state, and the reservation chart. Restyle them with the v3
tokens while preserving their data meaning and interaction contracts.

## 6. Landing composition

- Full-bleed night hero, approximately 640–700px on desktop; mobile remains content-driven.
- Original unbranded train/rail-light artwork occupies the lower-left; center and upper
  regions remain calm for copy. Never bake text or UI into the image.
- Tomorrow-only badge, display headline, assistant summary, and AI box form one hierarchy.
- The light content floor rises under the AI box; the trust strip supports rather than
  competes with it.
- Below the fold: editorial How it works, live demand, multilingual proof, asymmetric
  sample journeys, honesty disclosure, and a compact footer.
- No invented metrics or dead marketing links.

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

- Hover/press: 150ms. Surface changes: 200–300ms. Page entrance: at most 500ms.
- Animate transform and opacity only. Motion must explain state or hierarchy.
- The hero glow may move almost imperceptibly; do not animate large bouncing blobs.
- `prefers-reduced-motion` collapses pulses, cascades, springs, and type-on effects.
- Between 09:59:55 and booking submission, nothing animates except the server clock and
  honest progress stream.
- Normal text contrast is at least 4.5:1; large text and UI graphics at least 3:1.
- Focus is always visible, with saffron plus a contrasting offset on navy.
- Icon-only controls require names; forms keep visible labels and inline recovery.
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
raw component hex values; page-specific spacing and shadow inventions.
