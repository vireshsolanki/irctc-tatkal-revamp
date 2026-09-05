import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";

// Same capture logic as tools/verify.mjs, but scoped to states whose name
// starts with a given prefix (argv[2]) so a single package/screen can be
// re-verified without re-capturing the whole app. Usage:
//   VERIFY_BASE_URL=http://127.0.0.1:3001 node tools/verify-subset.mjs landing-
const prefix = process.argv[2];
if (!prefix) {
  console.error("Usage: node tools/verify-subset.mjs <name-prefix>");
  process.exit(1);
}

const allStates = JSON.parse(await readFile(new URL("./states.json", import.meta.url)));
const states = allStates.filter((state) => state.name.startsWith(prefix));
if (states.length === 0) {
  console.error(`No states match prefix "${prefix}"`);
  process.exit(1);
}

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
