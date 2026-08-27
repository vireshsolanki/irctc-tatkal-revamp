import { expect, test } from "../playwright.mjs";
import { runtimeConfig } from "../support/config.mjs";
import { openPlansHome, openSeededPlan, windowOpensAtISO } from "../support/ui.mjs";

const config = runtimeConfig();

// v2 revamp: Search (`/`) → `/trains` → `/ready` → `/book` was replaced by
// scheduled "plans". `/` now hosts a Plans home that auto-hydrates a demo
// seed plan (train 22998 / class 2A / date 2026-08-29 / 2 passengers), and
// each plan opens into a one-tap race screen at `/race/[planId]`. Copy
// asserted below is pinned by frontend/checks/{plans,race,bots}.md.

const seedFareTotal = config.seedFarePerPassenger * config.seedPassengerCount;
const windowOpensAt = windowOpensAtISO(config.seedJourneyDate);
const justBeforeWindow = new Date(Date.parse(windowOpensAt) - 5_000).toISOString();
const wellBeforeWindow = new Date(Date.parse(windowOpensAt) - 3 * 24 * 60 * 60 * 1000).toISOString();

test.describe("frontend booking automation", () => {
  test("opens the seeded plan, pays on the race screen, and reaches the confirmed PNR", async ({ page }) => {
    await openPlansHome(page, config);

    const main = page.locator('main[data-ready="true"]');
    await expect(main).toBeVisible({ timeout: 20_000 });

    // Plans home: the pre-seeded demo plan card is visible with its key
    // details (frontend/checks/plans.md #3-#7).
    const seededCard = page.getByRole("button").filter({ hasText: config.seedTrainID });
    await expect(seededCard).toBeVisible({ timeout: 20_000 });
    await expect(seededCard).toContainText(config.seedTrainName);
    await expect(seededCard).toContainText(config.seedClassCode);
    await expect(seededCard).toContainText(`${config.seedPassengerCount} passenger`);
    await expect(seededCard).toContainText("Open race");

    // Opening the plan navigates to its race screen.
    await seededCard.click();
    await expect(page).toHaveURL(new RegExp(`/race/${config.seedPlanId}`));

    // Re-enter the race screen with a controlled clock and a forced
    // `payable` state so the one-tap pay button is deterministically
    // available regardless of the wall-clock time this suite runs at.
    // `?state=` always wins over the clock-derived state (checks/race.md).
    await openSeededPlan(page, config, { now: justBeforeWindow, demo: "1", state: "payable" });
    await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 20_000 });

    const payButton = page.getByRole("button", { name: /^Pay ₹[\d,]+ now$/ });
    await expect(payButton).toBeVisible({ timeout: 20_000 });
    if (seedFareTotal) {
      await expect(payButton).toContainText(`₹${seedFareTotal.toLocaleString("en-IN")}`);
    }
    await payButton.click();

    // Staged pay stream (Proof of presence → Wallet hold → Berth allocation
    // → Settlement → PNR reveal) resolves to a confirmed ticket. The PNR
    // itself may be a demo/mock value, so match on shape rather than an
    // exact code.
    const pnrText = page.locator("text=/[A-Z0-9]{6,}/").first();
    await expect(pnrText).toBeVisible({ timeout: 20_000 });

    // Confirmed state taps through to /pnr/[pnr] (checks/race.md #8). The
    // exact action label isn't pinned in the contract, so accept any
    // reasonable PNR-labelled control or a direct link to /pnr/.
    const pnrLink = page.locator('a[href*="/pnr/"]').first();
    const pnrButton = page.getByRole("button", { name: /pnr/i }).or(page.getByRole("link", { name: /pnr/i }));
    if (await pnrLink.count()) {
      await pnrLink.click();
    } else {
      await expect(pnrButton.first()).toBeVisible({ timeout: 20_000 });
      await pnrButton.first().click();
    }

    await expect(page).toHaveURL(/\/pnr\//);
  });

  test("keeps the pay button hidden while a plan's window is still upcoming", async ({ page }) => {
    // No `?state=` override here: this proves the screen's own clock-driven
    // derivation (not a forced state) still blocks payment before the
    // window opens, mirroring the old "future date stays blocked" guard.
    await openSeededPlan(page, config, { now: wellBeforeWindow, demo: "1" });

    await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: /^Pay ₹[\d,]+ now$/ })).toHaveCount(0);

    // Far from the window the screen shows a countdown / unarmed affordance
    // rather than any payable control (checks/race.md "before" state;
    // checks/bots.md unarmed copy "Arms at T−2:00").
    const blockedSignal = page
      .getByText("Arms at T−2:00")
      .or(page.getByText(/opens/i))
      .or(page.getByText(/\d{1,2}:\d{2}:\d{2}/));
    await expect(blockedSignal.first()).toBeVisible({ timeout: 20_000 });
  });
});
