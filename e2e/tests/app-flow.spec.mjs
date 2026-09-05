import { expect, test } from "../playwright.mjs";
import { discoverLiveTargets, topUpWallet } from "../support/backend.mjs";
import { runtimeConfig } from "../support/config.mjs";
import { openPlansHome, raceURL, seedPlans, signInThroughUI, windowOpensAtISO } from "../support/ui.mjs";

const config = runtimeConfig();

function livePlan(seed, planId, passengerIds) {
  return {
    id: planId,
    trainId: seed.trainId,
    classCode: seed.classCode,
    date: seed.date,
    passengerIds,
    paymentMethodId: config.paymentMethodID,
    farePerPassenger: seed.farePerPassenger,
    fallbackOrder: ["same-train-class", "other-train", "other-date", "waitlist"],
    status: "scheduled",
    createdAt: Date.now(),
  };
}

test.describe("frontend booking automation", () => {
  test("opens the seeded plan, pays on the race screen, and reaches the confirmed PNR", async ({ page, request }) => {
    const { browser: seed } = await discoverLiveTargets(request, config);
    const passengerIds = ["anita", "ravi"].slice(0, config.seedPassengerCount);
    const planId = `e2e-live-${seed.trainId.toLowerCase()}-${seed.classCode.toLowerCase()}`;
    const seedFareTotal = seed.farePerPassenger * passengerIds.length;
    const justBeforeWindow = new Date(Date.parse(windowOpensAtISO(seed.date)) - 5_000).toISOString();

    await topUpWallet(request, config, config.userID, config.topUpPaise);
    await seedPlans(page, [livePlan(seed, planId, passengerIds)]);

    await openPlansHome(page, config);
    await signInThroughUI(page, request, config);

    const main = page.locator('main[data-ready="true"]');
    await expect(main).toBeVisible({ timeout: 20_000 });

    const seededCard = page.getByRole("button").filter({ hasText: seed.trainId });
    await expect(seededCard).toBeVisible({ timeout: 20_000 });
    await expect(seededCard).toContainText(seed.trainName);
    await expect(seededCard).toContainText(`${passengerIds.length} passenger`);
    await expect(seededCard).toContainText("Open race");

    await seededCard.click();
    await expect(page).toHaveURL(new RegExp(`/race/${planId}`));

    await page.goto(raceURL(config, planId, { now: justBeforeWindow, demo: "1", state: "payable" }), { waitUntil: "domcontentloaded" });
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

  test("keeps the pay button hidden while a plan's window is still upcoming", async ({ page, request }) => {
    const { browser: seed } = await discoverLiveTargets(request, config);
    const planId = `e2e-before-${seed.trainId.toLowerCase()}-${seed.classCode.toLowerCase()}`;
    const wellBeforeWindow = new Date(Date.parse(windowOpensAtISO(seed.date)) - 3 * 24 * 60 * 60 * 1000).toISOString();
    await seedPlans(page, [livePlan(seed, planId, ["anita", "ravi"].slice(0, config.seedPassengerCount))]);
    await page.goto(raceURL(config, planId, { now: wellBeforeWindow, demo: "1" }), { waitUntil: "domcontentloaded" });

    await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: /^Pay ₹[\d,]+ now$/ })).toHaveCount(0);

    await expect(page.getByText("Countdown to Tatkal")).toBeVisible({ timeout: 20_000 });
  });
});
