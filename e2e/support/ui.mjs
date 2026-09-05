import { expect } from "../playwright.mjs";
import { extractCaptchaAnswer } from "./backend.mjs";

export async function signInThroughUI(page, request, config) {
  const dialog = page.getByRole("dialog", { name: /Sign in to Platform 10/i });
  const isAlreadyOpen = await dialog.isVisible().catch(() => false);
  if (!isAlreadyOpen) {
    await page.goto(config.webBaseURL, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^Sign in$/ }).click();
  }

  await expect(dialog).toBeVisible();
  await dialog.getByLabel("User ID").fill(config.userID);
  await dialog.locator("#login-password").fill(config.userPassword);

  const challengeImage = dialog.getByAltText("Visual verification challenge");
  await expect(challengeImage).toBeVisible({ timeout: 10_000 });
  const source = await challengeImage.getAttribute("src");
  if (!source) {
    throw new Error("captcha image source was empty");
  }
  const visual = await request.get(source);
  if (!visual.ok()) {
    throw new Error(`captcha visual fetch failed with ${visual.status()}`);
  }
  const answer = extractCaptchaAnswer(await visual.text());
  await dialog.getByLabel("Challenge answer").fill(answer);
  await dialog.getByRole("button", { name: /Sign in/ }).click();
  await expect(dialog).toBeHidden();
}

export async function seedRefreshSession(page, refreshToken) {
  await page.addInitScript((token) => {
    window.sessionStorage.setItem("platform-10-refresh", token);
  }, refreshToken);
}

export async function seedPlans(page, plans) {
  await page.addInitScript((items) => {
    window.localStorage.setItem("platform-10-plans", JSON.stringify({
      state: {
        plans: items,
      },
      version: 0,
    }));
  }, plans);
}

/**
 * v2 revamp: the multi-step Search → Trains → Ready Room → Book journey was
 * replaced by scheduled "plans" on `/` that open into a one-tap race screen
 * at `/race/[planId]`. These helpers build/navigate to app URLs with the
 * harness-only query params the contract pins (see frontend/checks/race.md):
 *   - `now`   freezes the server clock (ISO string)
 *   - `state` forces a specific race state (before|armed|payable|paying|
 *             confirmed|soldout|waitlisted|reverify|error) and always wins
 *             over the clock-derived state
 *   - `demo`  ("1") runs the booking mechanics against mocked data instead
 *             of the real backend
 */
export function buildAppURL(baseURL, pathname, params = {}) {
  const url = new URL(pathname, baseURL);
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) {
      continue;
    }
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}

export function raceURL(config, planId, params = {}) {
  return buildAppURL(config.webBaseURL, `/race/${encodeURIComponent(planId)}`, params);
}

export async function openPlansHome(page, config, params = {}) {
  await page.goto(buildAppURL(config.webBaseURL, "/plans", params), { waitUntil: "domcontentloaded" });
}

export async function openSeededPlan(page, config, params = {}) {
  await page.goto(raceURL(config, config.seedPlanId, params), { waitUntil: "domcontentloaded" });
}

/**
 * Mirrors the Tatkal-window rule documented in frontend/src/lib/window.ts
 * (`deriveWindow`) and pinned by frontend/checks/race.md: the window opens
 * at 10:00 IST one calendar day before the journey date. Returns the ISO
 * instant for "T-0" (window open / payable) so tests can offset from it
 * without depending on frontend source.
 */
export function windowOpensAtISO(journeyDate) {
  const [year, month, day] = journeyDate.split("-").map(Number);
  // 10:00 IST == 04:30 UTC. JS Date normalises a day-of-month of 0 (or
  // negative) back across the month/year boundary, so `day - 1` is safe.
  return new Date(Date.UTC(year, month - 1, day - 1, 4, 30, 0)).toISOString();
}
