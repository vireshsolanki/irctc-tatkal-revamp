import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";

const states = JSON.parse(await readFile(new URL("./states.json", import.meta.url)));
await mkdir(new URL("../screens/", import.meta.url), { recursive: true });
const base = process.env.VERIFY_BASE_URL ?? "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
for (const state of states) {
  for (const viewport of state.mobile ? [{ width: 1280, height: 900, suffix: "desktop" }, { width: 390, height: 844, suffix: "mobile" }] : [{ width: 1280, height: 900, suffix: "desktop" }]) {
    const page = await browser.newPage({ viewport });
    await page.goto(`${base}${state.path}`, { waitUntil: "networkidle" });
    await page.locator("[data-ready='true']").waitFor();
    if (state.click) await page.getByRole("button", { name: state.click }).click();
    await page.screenshot({ path: resolve("screens", `${state.name}-${viewport.suffix}.png`), fullPage: true });
    await page.close();
    console.log(`${state.name}-${viewport.suffix}: captured`);
  }
}
await browser.close();
