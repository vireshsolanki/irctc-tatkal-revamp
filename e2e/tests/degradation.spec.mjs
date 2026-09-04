import { expect, test } from "../playwright.mjs";
import { runtimeConfig } from "../support/config.mjs";
import {
  createPlannerSession,
  openPlannerSession,
  paySeededPlanToConfirmation,
  quickModeLink,
} from "../support/planner.mjs";

// Proves the planner degrades gracefully when the chat route itself is down
// (Sarvam breaker open / no key), and that the rest of the app — Quick mode
// and the existing one-tap race booking — is unaffected. Run it with:
//
//   cd frontend && AGENT_DISABLED=1 npm run dev
//
// then, from the repo root, in a second terminal:
//
//   E2E_SKIP_STACK_RESET=1 npm run e2e:test
//
// (`AGENT_DISABLED=1` makes `agentEnabled()` — src/agent/model.ts — false, so
// `/api/agent/chat` returns the {message, recovery} 503 envelope instead of
// running the pipeline; see PRD.md §12 and docs/11-demo-runbook.md. The Go
// backend must still be up for the race/pay half of this test.)

const config = runtimeConfig();
const NOW = "2026-09-04T21:00:00+05:30";

test.describe("planner degradation", () => {
  test("chat route down: banner offers Quick mode, and the existing race flow still books", async ({ page, request }) => {
    const sessionId = await createPlannerSession(request, config);
    await openPlannerSession(page, config, sessionId, {
      q: "Ahmedabad se Mumbai kal, sleeper, 2 log",
      now: NOW,
    });

    // The 503 envelope's banner (PlannerScreen.tsx) and its "Open Quick mode" link.
    const link = quickModeLink(page);
    await expect(link).toBeVisible({ timeout: 20_000 });
    const href = await link.getAttribute("href");
    expect(href).toMatch(/^\/plan\/new\?/);

    await link.click();
    await expect(page).toHaveURL(/\/plan\/new\?/, { timeout: 20_000 });
    // The banner's link and the page it opens must agree on quota=GN — Quick
    // mode is the only place that books outside the Tatkal quota the helper
    // itself is scoped to (PRD §5.3).
    expect(new URL(page.url()).searchParams.get("quota")).toBe("GN");

    // Whether from/to/class actually arrive pre-filled here depends on the
    // chat route extracting slots before it fails, which the degraded path
    // does not attempt yet (out of this package's scope — src/app/api/agent/**
    // — see PRD.md §12 "extracted slots pre-fill quick mode" for the intended
    // future behaviour). What IS this package's job, and is asserted next, is
    // that `/plan/new`'s own prefill renders correctly for whatever from/to
    // it is given — i.e. the handoff mechanics work end to end today, and
    // will show real values the moment the chat route starts sending them.
    await page.goto(
      `${config.webBaseURL}/plan/new?from=${config.routeFrom}&to=${config.routeTo}&quota=GN`,
      { waitUntil: "domcontentloaded" },
    );
    await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(new RegExp(`${config.routeFrom}.*${config.routeTo}`)).first()).toBeVisible({
      timeout: 20_000,
    });

    // The planner being down must not touch the existing, independent
    // one-tap booking path: the seeded plan still arms, pays, and confirms.
    await paySeededPlanToConfirmation(page, config);
  });
});
