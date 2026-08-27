import { expect, test } from "../playwright.mjs";
import { ensureStackReady, loginViaAPI, topUpWallet } from "../support/backend.mjs";
import { runtimeConfig } from "../support/config.mjs";
import { seedRefreshSession } from "../support/ui.mjs";

const config = runtimeConfig();
const uiUser = { userID: config.userID, userPassword: config.userPassword };
const futureGuardUser = { userID: "user_000002", userPassword: config.userPassword };
const today = "2026-08-27";

test.describe("frontend booking automation", () => {
  test.beforeEach(async ({ request }) => {
    await ensureStackReady(request, config);
  });

  test("searches, arms, books, and opens the PNR page", async ({ page, request }) => {
    test.skip(config.openJourneyDate > today, "Browser booking-through-Ready-Room is configured for Friday, August 28, 2026, which is in the future on Thursday, August 27, 2026. Backend booking remains covered by the API suites.");

    await topUpWallet(request, config, uiUser.userID, config.topUpPaise);
    const tokens = await loginViaAPI(request, config, uiUser);
    await seedRefreshSession(page, tokens.refresh);

    await page.goto(`${config.webBaseURL}/ready?train=${config.openTrainID}&class=${config.openClassCode}&date=${config.openJourneyDate}`, {
      waitUntil: "domcontentloaded",
    });

    await expect(page).toHaveURL(/\/ready\?/);
    const readyButton = page.getByRole("button", { name: /Book now|Waiting for Tatkal/ });
    await expect(readyButton).toBeVisible({ timeout: 20_000 });
    const readyLabel = (await readyButton.textContent()) ?? "";
    test.skip(readyLabel.includes("Waiting for Tatkal"), "Friday, August 28, 2026 Tatkal booking is not open yet on Thursday, August 27, 2026 before 10:00 IST.");
    await expect(readyButton).toBeEnabled();
    await readyButton.click();

    await expect(page).toHaveURL(/\/book\?/);
    const confirm = page.getByRole("button", { name: "Confirm booking →" });
    await expect(confirm).toBeEnabled();
    await confirm.click();

    await expect(page.getByRole("heading", { name: "Booking request received" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "View PNR →" }).click();

    await expect(page).toHaveURL(/\/pnr\//);
    await expect(page.locator("header").getByText("Reservation chart", { exact: true })).toBeVisible();
    await expect(page.locator("text=/[A-Z0-9]{10,}/").first()).toBeVisible();
  });

  test("keeps the booking button blocked before Tatkal opens", async ({ page, request }) => {
    await topUpWallet(request, config, futureGuardUser.userID, config.topUpPaise);
    const tokens = await loginViaAPI(request, config, futureGuardUser);
    await seedRefreshSession(page, tokens.refresh);

    await page.goto(`${config.webBaseURL}/book?train=${config.openTrainID}&class=${config.openClassCode}&date=${config.futureJourneyDate}`, {
      waitUntil: "domcontentloaded",
    });

    await expect(page.getByText("RailWallet, staged")).toBeVisible();
    await expect(page.getByRole("button", { name: "Waiting for Tatkal window" })).toBeDisabled();
    await expect(page.getByText(/(Railway window|Tatkal rule) · opens .* IST/i)).toBeVisible();
  });
});
