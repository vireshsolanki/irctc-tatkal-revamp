# Landing Page Checklist

Checklist for Platform 10 landing page (Package L4 / v4 design system).

- [x] Navigation and hero ≤ 800 px tall at 1280×900 so the trust strip peeks above the fold
- [x] Prompt box is the clearest interactive element above the fold (24 px radius, level-3 shadow)
- [x] Display type on hero headline with only "10:00." saffron via `{time}` placeholder
- [x] Dual hero glow is subtle with no banding, and safe under prefers-reduced-motion
- [ ] Prompt box submit arrow nudges 2 px on hover
- [x] Mic button displays saffron halo pulse (`animate-mic-pulse`) while listening
- [x] Trust strip is unboxed with hairline dividers, icons, and text (no card cells)
- [ ] Language band is one line, rotates every 4 s, pauses on hover, and dots have 44 px hit areas
- [x] Language band collapses to static rows under prefers-reduced-motion
- [x] How-it-works uses Section/SectionHeader anatomy with vertical hairline rail connector linking steps
- [x] Gallery is symmetric 4-up (2-up on tablet, snap-scroll on mobile) with timetable rows (dep, arr, duration, codes, +1 marker)
- [x] Live demand pill rendered in the gallery header aside slot
- [x] Gallery includes footnote disclaimer clarifying fixture data and non-implied availability
- [x] Honesty block distinguishes real vs simulated features in one joined composition
- [x] Footer carries navy chrome and links only to existing routes
- [x] Every user-facing string is routed via `landing.*` i18n keys with EN, HI, and GU parity
- [x] Minimum 44 px touch and click targets maintained across all interactive elements
- [x] Mobile: journey chips and gallery cards scroll horizontally; trust items stack vertically
- [x] Banned patterns respected: no emojis, purple accents, text gradients, or circular spinners
- [x] `data-ready="true"` attribute preserved on the hero `<main>` element
