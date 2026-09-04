import { expect, test } from "../playwright.mjs";
import { runtimeConfig } from "../support/config.mjs";
import { signInThroughUI } from "../support/ui.mjs";
import {
  clickSearchAndWaitForResults,
  dateChip,
  openPlannerSession,
  saveArmButton,
  submitPlannerPrompt,
} from "../support/planner.mjs";

// Exercises the live planner route end to end against AGENT_MOCK's deterministic
// fixture streams (src/fixtures/agent.ts) — not a real Sarvam call. Run it with:
//
//   cd frontend && AGENT_MOCK=1 npm run dev
//
// then, from the repo root, in a second terminal:
//
//   E2E_SKIP_STACK_RESET=1 npm run e2e:test
//
// (`AGENT_MOCK=1` makes `/api/agent/chat` stream pre-recorded parts instead of
// calling Sarvam — see docs/11-demo-runbook.md. The Go backend must still be up
// on the configured E2E_API_BASE_URL for the real sign-in + POST /api/plans.)

const config = runtimeConfig();
// "tomorrow" from this instant is 2026-09-05, matching src/fixtures/agent.ts's
// FIXTURE_JOURNEY_DATE ("Tomorrow · Sat 5 Sep") that the mock scenarios assume.
const NOW = "2026-09-04T21:00:00+05:30";
const PROMPT = "Ahmedabad se Mumbai kal, sleeper, 2 log";

test.describe("live planner", () => {
  test("prompt to plan: read-back, search, sign in, save & arm to the race screen", async ({ page, request }) => {
    const sessionId = await submitPlannerPrompt(page, config, { now: NOW, prompt: PROMPT });
    await expect(page).toHaveURL(new RegExp(`/planner/${sessionId}`));

    // The date chip always reads "Tomorrow · <day>" — the mock's "confirm-slots"
    // scenario fires for this sentence (from+to+class all resolved, quantity
    // stated), so a read-back with a Search button follows.
    await expect(dateChip(page)).toContainText(/tomorrow/i, { timeout: 20_000 });
    await expect(page.getByRole("button", { name: /^search$/i })).toBeVisible({ timeout: 20_000 });

    await clickSearchAndWaitForResults(page);

    // Sign-in runs through the shared UI helper (its own trip via the home
    // page); the browser keeps the resulting session for the rest of this test.
    await signInThroughUI(page, request, config);

    // Re-open the same session now that the browser is signed in, and redo
    // the (idempotent, mock-driven) search so there is a candidate to save.
    await openPlannerSession(page, config, sessionId, { q: PROMPT, now: NOW });
    await clickSearchAndWaitForResults(page);
    await expect(page.getByRole("button", { name: /session ready/i })).toBeVisible({ timeout: 20_000 });

    await saveArmButton(page).click();
    await expect(page).toHaveURL(/\/race\//, { timeout: 20_000 });
  });
});
