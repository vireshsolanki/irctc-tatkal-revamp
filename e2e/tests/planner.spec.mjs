import { expect, test } from "../playwright.mjs";
import { runtimeConfig } from "../support/config.mjs";
import { signInThroughUI } from "../support/ui.mjs";
import {
  bookTatkalButton,
  submitPlannerPrompt,
  waitForResults,
} from "../support/planner.mjs";

// Exercises the live planner route end to end:
// Landing page prompt -> planner chat thread -> wait for results ->
// assert Top Match card -> click Book Tatkal on first card -> sign in -> race screen.

const config = runtimeConfig();
// "tomorrow" from this instant is 2026-09-05, matching src/fixtures/agent.ts's
// FIXTURE_JOURNEY_DATE ("Tomorrow · Sat 5 Sep") that the mock scenarios assume.
const NOW = "2026-09-04T21:00:00+05:30";
const PROMPT = "Trains from Ahmedabad to Mumbai tomorrow, sleeper, 2 passengers";

test.describe("live planner", () => {
  test("prompt to plan: landing, results, top match, book tatkal, sign in, to race screen", async ({ page, request }) => {
    test.setTimeout(60_000);
    const sessionId = await submitPlannerPrompt(page, config, { now: NOW, prompt: PROMPT });
    await expect(page).toHaveURL(new RegExp(`/planner/${sessionId}`));

    await waitForResults(page);
    await expect(page.getByText(/top match|सबसे बेहतरीन विकल्प|શ્રેષ્ઠ મેળ/i).first()).toBeVisible({ timeout: 20_000 });

    await bookTatkalButton(page).first().click();
    await signInThroughUI(page, request, config);

    await expect(page).toHaveURL(/\/race\//, { timeout: 30_000 });
  });
});
