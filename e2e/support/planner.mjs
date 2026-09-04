import { expect } from "../playwright.mjs";
import { buildAppURL, openSeededPlan, windowOpensAtISO } from "./ui.mjs";

/**
 * Helpers for the planner (`/planner/[sessionId]`) e2e flows. Mirrors the
 * shape of e2e/support/ui.mjs (buildAppURL-based, config-driven) so
 * planner.spec.mjs and degradation.spec.mjs read like the rest of the suite.
 */

export function plannerURL(config, sessionId, params = {}) {
  return buildAppURL(config.webBaseURL, `/planner/${encodeURIComponent(sessionId)}`, params);
}

/** Parses the session id out of a `/planner/<id>...` URL. */
export function sessionIdFromURL(url) {
  const match = new URL(url).pathname.match(/\/planner\/([^/]+)/);
  if (!match) throw new Error(`not a planner URL: ${url}`);
  return decodeURIComponent(match[1]);
}

/**
 * Drives the landing page's prompt box exactly like a person: opens `/`
 * (optionally with a frozen `?now=` and `?lang=`), fills the composer
 * textarea, and clicks the submit arrow. Waits for the app's own
 * `router.push` to `/planner/<sessionId>` (the id the app itself mints, via
 * `POST /api/agent/sessions` or its client-side fallback) and returns it.
 */
export async function submitPlannerPrompt(page, config, { prompt, now, lang } = {}) {
  await page.goto(buildAppURL(config.webBaseURL, "/", { now, lang }), { waitUntil: "domcontentloaded" });
  await page.locator("textarea").first().fill(prompt);
  await page.getByRole("button", { name: /plan it|प्लान बनाएँ|પ્લાન બનાવો/i }).click();
  await page.waitForURL(/\/planner\//, { timeout: 20_000 });
  return sessionIdFromURL(page.url());
}

/** Re-opens a planner session directly by URL — e.g. once the browser is already signed in, or to force `?q=`/`?now=` without the landing page. */
export async function openPlannerSession(page, config, sessionId, params = {}) {
  await page.goto(plannerURL(config, sessionId, params), { waitUntil: "domcontentloaded" });
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 20_000 });
}

/** The locked date chip (`SlotChips`'s `aria-label="Locked to tomorrow"` span) — always reads "Tomorrow · <day>", never an editable date. */
export function dateChip(page) {
  return page.locator('[aria-label="Locked to tomorrow"]');
}

/** `ReadBackBar`'s Search button — appears once from/to/class are all resolved and the turn needs a read-back confirm before any tool runs. */
export function readBackSearchButton(page) {
  return page.getByRole("button", { name: /^(search|खोजें|શોધો)$/i });
}

/** `PlanPanel`'s "Save & arm for 10:00" button. */
export function saveArmButton(page) {
  return page.getByRole("button", { name: /save\s*&?\s*arm|सेव करें|સેવ કરો/i });
}

/** Clicks the read-back bar's Search button and waits for a train card (Tatkal fare line) plus an enabled Save & arm button. */
export async function clickSearchAndWaitForResults(page) {
  const button = readBackSearchButton(page);
  await expect(button).toBeVisible({ timeout: 20_000 });
  await button.click();
  await expect(page.getByText(/Tatkal/i).first()).toBeVisible({ timeout: 20_000 });
  await expect(saveArmButton(page)).toBeEnabled({ timeout: 20_000 });
}

/**
 * `PlannerScreen`'s 503 banner ("The planner is busy...") plus its
 * "Open Quick mode" link to `/plan/new`, shown when the chat route itself
 * fails (breaker open / `AGENT_DISABLED=1`).
 */
export function quickModeLink(page) {
  return page.getByRole("link", { name: /quick mode/i });
}

/**
 * Runs the existing seeded-plan pay flow (mirrors
 * e2e/tests/app-flow.spec.mjs) so degradation.spec.mjs can prove booking
 * still works while the planner is degraded: opens `/race/[seedPlanId]`
 * pinned `payable` just before the window, pays, and reaches a PNR.
 */
export async function paySeededPlanToConfirmation(page, config) {
  const windowOpensAt = windowOpensAtISO(config.seedJourneyDate);
  const justBeforeWindow = new Date(Date.parse(windowOpensAt) - 5_000).toISOString();

  await openSeededPlan(page, config, { now: justBeforeWindow, demo: "1", state: "payable" });
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 20_000 });

  const payButton = page.getByRole("button", { name: /^Pay ₹[\d,]+ now$/ });
  await expect(payButton).toBeVisible({ timeout: 20_000 });
  await payButton.click();

  const pnrText = page.locator("text=/[A-Z0-9]{6,}/").first();
  await expect(pnrText).toBeVisible({ timeout: 20_000 });
}

/** Creates a real planner session via POST /api/agent/sessions. */
export async function createPlannerSession(requestOrConfig, maybeConfig, options = {}) {
  if (requestOrConfig && typeof requestOrConfig.post === "function") {
    const config = maybeConfig;
    const res = await requestOrConfig.post(buildAppURL(config.webBaseURL, "/api/agent/sessions"), {
      data: { language: options.language || "en" },
    });
    if (!res.ok()) {
      throw new Error(`POST /api/agent/sessions failed: ${res.status()}`);
    }
    const body = await res.json();
    return body.sessionId;
  }
  const config = requestOrConfig;
  const opts = maybeConfig || {};
  const res = await fetch(buildAppURL(config.webBaseURL, "/api/agent/sessions"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ language: opts.language || "en" }),
  });
  if (!res.ok) {
    throw new Error(`POST /api/agent/sessions failed: ${res.status}`);
  }
  const body = await res.json();
  return body.sessionId;
}

export const createSession = createPlannerSession;

