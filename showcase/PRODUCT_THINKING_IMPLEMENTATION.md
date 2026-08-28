# Product thinking / showcase implementation handoff

Status: **partially implemented and intentionally paused** at the user's request to document the work.

This handoff records the changes made after reading `showcase/product_thinking.md`, what was already complete from the earlier showcase pass, and what remains before the visual restructuring should be considered finished.

## Already implemented

### Existing showcase baseline

- Standalone Next.js 16 / React 19 / TypeScript / Tailwind app under `showcase/`.
- Static export configuration (`output: "export"`) with no API routes, server actions, authentication, cookies, backend rewrites, or runtime data fetching.
- Deterministic reducer-driven scenario engine with all fifteen scenarios.
- Product simulator, system explorer, security lab, inventory heatmap, operations evidence, research/compliance sections, and local fixtures.
- Evidence badges for Implemented, Simulated, and Planned claims.
- Optional MP4/WebM, YouTube, Vimeo, and Loom video allowlist.
- Responsive CSS, keyboard focus states, reduced-motion rules, and Playwright coverage.

Before this pass, the baseline verification had passed:

- 54 Vitest tests
- 17 default static-export Playwright tests
- 1 configured-video Playwright test
- typecheck, lint, and production build

The existing frontend and backend trees were not modified.

### Product thinking content

`src/features/thinking/ProductThinking.tsx` has been added as a new tab surface based on `product_thinking.md`. It includes:

- The core thesis: “Tatkal is a typing race. We remove the race, not the scarcity.”
- Scarcity visual comparing 20 lakh demand with 2 lakh seats.
- An emotion-journey graph showing the current experience falling to −5 at 10:00.
- A current-rule versus proposed-rule comparison.
- A “move the work” visual separating preparation from presence and payment.
- Ramesh, Priya, and agent-shop personas.
- The five-step new journey: make a plan, show you are here, the window opens, review/pay, clear outcome.
- The deliberate constraint explaining why full automation was not chosen.
- Accessible table fallback for the emotion chart.

### Product demo cleanup

`src/features/demo/DemoExperience.tsx` was rewritten to:

- Lead with the review-and-pay, randomized-admission product idea rather than a technical/backend disclaimer.
- Use plain-language copy such as “Presence confirmed”, “Payment reserved”, and “Seat assigned”.
- Show the 20 lakh / 2 lakh scarcity ratio in the hero.
- Add a four-step “new journey” ribbon.
- Limit product-facing scenario choices to understandable booking/payment outcomes.
- Remove the video player from the product demo.
- Replace technical invariant copy with user-facing language such as “No seat sold twice” and “Payment protected”.
- Add tour anchors for the problem, journey, presence check, simulator, and outcome sections.
- Add a clearer failure comparison: today’s “No seats available” versus a useful fair miss.

### Separate demo film tab

`src/features/video/VideoExperience.tsx` has been added. It gives the recording its own tab and includes:

- A dedicated Demo film hero.
- The existing safe video player/placeholder.
- Three evaluator prompts: preparation before the 10:00 window, allocation versus settlement, and legible failure.
- A link back to the interactive product demo.

### Navigation and evaluator tour

`ShowcaseTab` now supports:

- `?tab=demo`
- `?tab=thinking`
- `?tab=system&section=architecture`
- `?tab=video`

`ShowcaseApp.tsx` now includes a “Take the tour” control using Driver.js. The tour:

- Navigates to the product demo when started from another tab.
- Highlights five product-specific sections.
- Uses progress, Back/Next, and a close action.
- Disables animation when `prefers-reduced-motion` is enabled.
- Keeps all state in memory; it does not add cookies or local storage.

`driver.js` has been added to `package.json` and `package-lock.json`.

## Remaining work

### 1. Finish styling the new surfaces

The new React markup is present, but the main stylesheet still mostly contains the previous showcase styles. Add dedicated styles for:

- `.thinking-page`, `.thinking-hero`, `.scarcity-visual`, `.hero-proof`
- `.emotion-section`, `.emotion-card`, `.emotion-plot`, `.emotion-point`, `.emotion-fill`, `.chart-data`
- `.selection-grid`, `.selection-card`, `.selection-switch`
- `.moved-work-visual`, `.calm-zone`, `.moment-zone`
- `.persona-grid`, `.persona-avatar`, `.need-line`
- `.north-star-journey`, `.automation-grid`, `.tradeoff-callout`
- `.video-page`, `.video-page-hero`, `.watch-for`, `.film-boundary`
- `.tour-button`, `.tab-short`, `.tab-wide`, and the Driver.js `.platform-tour` theme

The stylesheet should preserve the existing navy/saffron/board-yellow system, 4/8px spacing rhythm, 44px touch targets, and mobile breakpoints. Keep the emotion chart CSS-only or use a semantic table fallback; do not add a remote chart service.

### 2. Add the Driver.js stylesheet import/theme

Driver.js is installed and dynamically imported, but its CSS import and Platform 10-specific popover styling still need to be added. The intended implementation is either:

```css
@import "driver.js/dist/driver.css";
```

at the top of `src/app/globals.css`, followed by scoped `.platform-tour` overrides, or an equivalent global import accepted by Next.js.

### 3. Update tests for the new information architecture

The previous Playwright tests still assume the video is on the product demo. Add/update coverage for:

- `?tab=thinking` rendering `data-testid="product-thinking"`.
- `?tab=video` rendering `data-testid="video-page"`.
- Product demo containing no video frame.
- Product thinking graph and accessible table fallback.
- The four primary tabs and reloadable query links.
- “Take the tour” opening Driver.js and Escape closing it.
- Reduced motion for Driver.js as well as the result animation.
- 375px, 768px, and 1440px overflow checks after the new layouts are styled.

### 4. Re-run verification after styling

The latest React/navigation changes were not verified after this handoff was started. Run:

```powershell
cd C:\Users\Kushal\Desktop\BWMI\BWMI-Hack\showcase
npm ci
npm run typecheck
npm run lint
npm run test
npm run build
npm run test:e2e
```

Also run the configured-video build/test once more if the video tab changes its selectors.

### 5. Optional copy cleanup

- Decide whether “Demo film” or “Backend walkthrough” is the final tab label.
- Decide whether technical labels such as “PNR” should remain as a secondary booking reference label for evaluator clarity.
- Confirm whether the technical README should retain the words “backend-free”; visible product UI labels have already been removed from the new direction, but README/evidence copy can remain technical.

## Current file map for this pass

- `src/components/ShowcaseApp.tsx` — four-tab navigation and Driver.js tour.
- `src/features/demo/DemoExperience.tsx` — cleaned product flow, no video.
- `src/features/thinking/ProductThinking.tsx` — new product-thinking tab.
- `src/features/video/VideoExperience.tsx` — new separate film tab.
- `src/types/showcase.ts` — expanded `ShowcaseTab` union.
- `package.json` / `package-lock.json` — Driver.js dependency.
- `src/app/globals.css` — existing styles; new tab styles remain to be added.
- `e2e/showcase.spec.ts` — existing tests; new tab/tour assertions remain to be added.

## Product intent to preserve

The product-thinking document’s central decision should stay visible in every future polish pass:

> Scarcity is real. Selecting winners by typing speed is a choice.

The product demo should communicate that sentence first. The system explorer and film can then explain how the architecture supports it.
