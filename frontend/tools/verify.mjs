import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";

const states = JSON.parse(await readFile(new URL("./states.json", import.meta.url)));
await mkdir(new URL("../screens/", import.meta.url), { recursive: true });
const base = process.env.VERIFY_BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
for (const state of states) {
  for (const viewport of state.mobile ? [{ width: 1280, height: 900, suffix: "desktop" }, { width: 390, height: 844, suffix: "mobile" }] : [{ width: 1280, height: state.height ?? 900, suffix: "desktop" }]) {
    const page = await browser.newPage({ viewport });
    if (!state.mobile && state.height) await page.setViewportSize({ width: 1280, height: state.height });
    if (process.env.VERIFY_REDUCED_MOTION === "1") {
      await page.emulateMedia({ reducedMotion: "reduce" });
    }
    await page.goto(`${base}${state.path}`, { waitUntil: "networkidle" });
    await page.locator("[data-ready='true']").waitFor();
    if (state.click) await page.getByRole("button", { name: state.click }).click();
    if (state.waitMs) await page.waitForTimeout(state.waitMs);
    const scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < scrollHeight; y += viewport.height) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(120);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(800);
    await page.evaluate(async () => {
      const el = document.querySelector("section[aria-label='Ask in the language you use'] .min-w-0 > div");
      if (el && parseFloat(window.getComputedStyle(el).opacity) < 0.9) {
        await new Promise((r) => setTimeout(r, 450));
      }
    });
    const scrolledThread = await page.evaluate(() => {
      const el = document.querySelector("[role='log']");
      if (!(el instanceof HTMLElement)) return false;
      el.scrollTop = el.scrollHeight;
      return true;
    });
    if (scrolledThread) await page.waitForTimeout(300);
    await page.screenshot({ path: resolve("screens", `${state.name}-${viewport.suffix}.png`), fullPage: true });
    await page.close();
    console.log(`${state.name}-${viewport.suffix}: captured`);
  }
}
await browser.close();
