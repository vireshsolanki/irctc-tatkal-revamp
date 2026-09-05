# Platform 10 — Agent Instructions

Build a polished, demo-ready Tatkal-booking frontend with the smallest amount of
correct code. Optimize for the user’s one-tap booking race, not feature count.

## Mandatory context

Before planning, coding, reviewing, or changing UI, read these local sources of
truth in order:

1. `context/DESIGN.md` — frozen visual system, tokens, interaction rules, and bans.
2. `context/AGENT_BUILD_GUIDE.md` — product behavior, architecture, phases, and
   verification protocol.
3. `context/screenshorts/` — the supplied IRCTC reference screenshots. Inspect the
   relevant screenshot(s) visually before implementing the corresponding flow.
4. For Phase 2 work (landing page, `/planner`, voice, `/plans`): `../PRD.md` §6 (contracts) and
   §9 (frontend build spec), then `../docs/10-planner-build-notes.md`. The fixture host is
   `/planner/[sessionId]?state=<scenario>` (scenarios in `src/fixtures/agent.ts`), the live host
   uses `AGENT_MOCK=1` for a Sarvam-free run (`AGENT_DISABLED=1` turns the planner off entirely,
   falling back to Quick mode; `STT_DISABLED=1` hides the mic) — there is a single turn pipeline now,
   no `AGENT_LOOP` switch — and screenshots for one family come from
   `node tools/verify-subset.mjs planner-`. For any Sarvam API detail read
   `../docs/research/sarvam-reference.md`; do not call the Sarvam MCP tools.

Do not substitute memory, generic UI conventions, or an external design system for
these files. When they conflict, follow `DESIGN.md` for visual decisions and
`AGENT_BUILD_GUIDE.md` for product and engineering decisions. Treat both as frozen
during a build phase; record a proposed change in `src/NOTES.md` instead of silently
changing the design.

## Working style

- Write clean, minimal, typed code. Implement only what supports the six v1 views and
  the documented fixes; avoid speculative features, abstractions, dependencies, and
  refactors.
- Prefer existing primitives, contracts, fixtures, and tokens. Keep components under
  150 lines; split only at a meaningful boundary.
- Follow the file map when it exists. Do not create exploratory duplicate components
  or alternative data models.
- Keep shareable state in URL params, server data in TanStack Query, and the Ready
  Room/pending intent in the persisted Zustand store, as specified by the guide.
- Never put raw hex colors in component files. Use the CSS token system from
  `DESIGN.md`. Respect its typography, accessibility, motion, and anti-pattern bans.
- Preserve intentional user changes. Inspect the current diff before editing and do
  not revert unrelated work.

## Required build loop

For each scoped feature or screen, use this bounded loop:

1. Build the smallest complete change.
2. Run the relevant typecheck, lint, or unit test (`npm run test` alongside typecheck/lint), or build command.
3. Run the visual harness (`tools/verify.mjs` or `tools/verify-subset.mjs`) when it exists; inspect its generated
   screenshots against the applicable checklist (including the two new checklists `checks/landing.md` and
   `checks/planner.md`) and the context screenshots.
4. Fix the single highest-impact failed check, then repeat from step 2.

Use focused tests only: add or update tests for changed behavior, regressions, API
contracts, and critical flows. Do not add broad or low-value tests merely to increase
coverage. Do not claim visual correctness without inspecting screenshots.

Limit visual work to three build–verify–fix cycles per screen. If still failing,
document the failed check, attempts, and next hypothesis in `src/NOTES.md`, mark it
blocked, and move on. Before retrying, read `src/NOTES.md` so the same fix is not
repeated.

## Delegation

- Delegate only independent, bounded responsibilities that materially speed up the
  task (for example: one isolated screen, fixture/API contract work, or a focused
  review). Do not spawn a large agent swarm.
- Every subagent must use **Luna** (`gpt-5.6-luna`) and receive a precise ownership
  boundary, expected files, acceptance checks, and the required context references.
- Do not delegate final integration, acceptance, visual judgment, or release
  verification. The primary agent reviews diffs, resolves conflicts, runs the final
  checks, and inspects screenshots personally.
- Subagents must not broaden scope, alter frozen context files, introduce new
  dependencies, or overwrite work outside their assigned files.

## Engineering guardrails

- Use Next.js 16 App Router and strict TypeScript as defined in the build guide.
  Remember that `params` and `searchParams` are async in Next 16.
- Keep client components as leaf islands. Do not add manual `useMemo` or `useCallback`
  unless profiling justifies it.
- Use `src/lib/contract.ts` as the API source of truth, deterministic seeded fixtures,
  and an env-driven `NEXT_PUBLIC_API_BASE`.
- Preserve portability: Node runtime only; no edge runtime, Vercel-only packages, ISR,
  cache tags, or image optimization service dependencies.
- Follow the closed dependency list in the build guide. Any exception needs a written,
  task-specific justification before installation.
- Accessibility is required: keyboard-complete booking, visible Saffron focus states,
  44px touch targets, and `prefers-reduced-motion` support.

## Completion checklist

Before declaring work done, personally verify:

- The changed behavior works in its relevant success, loading, error, and regression
  states.
- Relevant tests/build checks pass, with no unrelated failures hidden or ignored.
- Applicable visual states were generated and visually checked against `checks/`,
  `context/DESIGN.md`, and `context/screenshorts/`.
- No dead controls, preselected filters, dropped booking intent, raw component colors,
  forbidden typography, or avoidable layout shift were introduced.
- The diff is minimal, readable, scoped, and preserves the project’s existing work.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
