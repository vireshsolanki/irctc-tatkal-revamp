import { expect } from "../playwright.mjs";
import { extractCaptchaAnswer } from "./backend.mjs";

export async function signInThroughUI(page, request, config) {
  await page.goto(config.webBaseURL, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /^Sign in$/ }).click();

  const dialog = page.getByRole("dialog", { name: /Sign in to Platform 10/i });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("User ID").fill(config.userID);
  await dialog.locator("#login-password").fill(config.userPassword);

  const challengeImage = dialog.getByAltText("Visual verification challenge");
  await expect(challengeImage).toBeVisible();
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
