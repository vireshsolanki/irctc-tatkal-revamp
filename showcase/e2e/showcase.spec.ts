import { expect, test, type Locator, type Page } from "@playwright/test";

const systemSections = [
  ["Architecture", "architecture-section"],
  ["AI planner", "planner-section"],
  ["Payments", "payments-section"],
  ["Bot defence", "security-section"],
  ["Inventory & fairness", "inventory-section"],
  ["Ops & evidence", "ops-section"],
  ["Research & compliance", "research-section"],
] as const;

const primaryTabs = [
  { label: "Product demo", tab: "demo", testId: "product-demo" },
  { label: "The app", tab: "app", testId: "app-tour" },
  { label: "Product thinking", tab: "thinking", testId: "product-thinking" },
  { label: "System explorer", tab: "system", testId: "system-explorer" },
  { label: "Engineering blog", tab: "engineering", testId: "engineering-blog" },
  { label: "Demo film", tab: "video", testId: "video-page" },
] as const;

const surfaces = [
  { name: "product demo", url: "/?tab=demo", testId: "product-demo" },
  { name: "the app", url: "/?tab=app", testId: "app-tour" },
  { name: "product thinking", url: "/?tab=thinking", testId: "product-thinking" },
  { name: "system architecture", url: "/?tab=system&section=architecture", testId: "architecture-section" },
  { name: "AI planner architecture", url: "/?tab=system&section=planner", testId: "planner-section" },
  { name: "system inventory", url: "/?tab=system&section=inventory", testId: "inventory-section" },
  { name: "engineering blog", url: "/?tab=engineering", testId: "engineering-blog" },
  { name: "demo film", url: "/?tab=video", testId: "video-page" },
  { name: "AWS proof", url: "/?tab=proof", testId: "aws-proof" },
] as const;

const pageWidths = (page: Page) => page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
const isOpen = (details: Locator) => details.evaluate((element) => (element as HTMLDetailsElement).open);

// Driver.js silently falls back to a zero-size #driver-dummy-element when a step selector matches nothing,
// so a step only counts as real when the highlighted node is a genuine, on-screen element.
const expectRealHighlight = async (page: Page) => {
  const highlighted = page.locator(".driver-active-element");
  await expect(highlighted).toHaveCount(1);
  await expect(page.locator("#driver-dummy-element")).toHaveCount(0);
  await expect(highlighted).toBeVisible();
  await expect(highlighted).toBeInViewport();
};

test("primary tabs and every system subsection are shareable", async ({ page }) => {
  await page.goto("/?tab=demo");
  await expect(page.getByTestId("product-demo")).toBeVisible();
  await page.getByRole("button", { name: "System explorer" }).click();
  await expect(page).toHaveURL(/tab=system/);

  for (const [label, testId] of systemSections) {
    await page.getByRole("button", { name: new RegExp(label) }).click();
    await expect(page.getByTestId(testId)).toBeVisible();
  }
});

test("the AI planner diagram shows deterministic control and the booking boundary", async ({ page }) => {
  await page.goto("/?tab=system&section=planner");
  const planner = page.getByTestId("planner-section");
  await expect(planner.getByRole("heading", { name: "The model talks. Code decides." })).toBeVisible();
  await expect(planner).toContainText("plan_trains");
  await expect(planner).toContainText("tomorrow in IST");
  await expect(planner).toContainText("ZERO WRITE TOOLS");
  await expect(planner).toContainText("No planner tool can save, arm, book, pay or touch the wallet");
});

test("all primary tabs are reachable from the header", async ({ page }) => {
  await page.goto("/?tab=demo");
  for (const { label, tab, testId } of primaryTabs) {
    await page.getByRole("button", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
    await expect(page.getByTestId(testId)).toBeVisible();
  }
});

for (const { label, tab, testId } of primaryTabs) {
  test(`the ?tab=${tab} deep link loads directly and survives a reload`, async ({ page }) => {
    await page.goto(`/?tab=${tab}`);
    await expect(page.getByTestId(testId)).toBeVisible();
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
    await expect(page.getByTestId(testId)).toBeVisible();
    await expect(page.getByRole("button", { name: label })).toHaveAttribute("aria-current", "page");
  });
}

test("an unknown tab falls back to the product demo", async ({ page }) => {
  await page.goto("/?tab=not-a-tab");
  await expect(page.getByTestId("product-demo")).toBeVisible();
  await expect(page.getByTestId("product-thinking")).toHaveCount(0);
  await expect(page.getByTestId("engineering-blog")).toHaveCount(0);
  await expect(page.getByTestId("video-page")).toHaveCount(0);
});

test.describe("booking scenario branches", () => {
  for (const [scenario, title] of [
    ["happy-path", "Berth B2 · 42 confirmed"],
    ["sold-out", "This train sold out"],
    ["waitlist", "Waitlist position WL 12"],
    ["payment-delayed", "Confirmed · settlement caught up"],
    ["payment-declined", "Payment declined · booking reversed"],
  ] as const) {
    test(`${scenario} reaches its deterministic result`, async ({ page }) => {
      await page.goto(`/?tab=demo&scenario=${scenario}`);
      await page.getByRole("button", { name: "Play scenario" }).click();
      await expect(page.getByTestId("scenario-result")).toContainText(title, { timeout: 10000 });
      await expect(page.getByTestId("scenario-result")).toContainText("No seat sold twice");
      await expect(page.getByTestId("scenario-result")).toContainText("Payment protected");
    });
  }
});

test("a scenario the product demo no longer offers falls back to one prepared booking", async ({ page }) => {
  await page.goto("/?tab=demo&scenario=duplicate");
  await page.getByRole("button", { name: "Play scenario" }).click();
  const result = page.getByTestId("scenario-result");
  await expect(result).toContainText("Berth B2 · 42 confirmed", { timeout: 10000 });
  await expect(result).toContainText("TK4214071");
  await expect(result.getByText("Booking reference", { exact: true })).toHaveCount(1);
});

test("security deep links preserve the rejection boundary", async ({ page }) => {
  for (const scenario of ["forged-token", "invalid-proof", "proof-replay", "spent-entitlement"]) {
    await page.goto(`/?tab=system&section=security&scenario=${scenario}`);
    await expect(page.getByTestId("security-section")).toContainText("Inventory unchanged");
    await expect(page.getByTestId("security-section")).toContainText("Wallet unchanged");
    await expect(page.getByTestId("security-section")).toContainText("Verification rejects");
  }
});

test("reload restores the same baseline while retaining the query", async ({ page }) => {
  await page.goto("/?tab=demo&scenario=sold-out");
  await page.getByRole("button", { name: "Step" }).click();
  await expect(page.locator(".event-active")).toHaveCount(1);
  await page.reload();
  await expect(page).toHaveURL(/scenario=sold-out/);
  await expect(page.locator(".event-active")).toHaveCount(0);
  await expect(page.getByText("Outcome appears here")).toBeVisible();
});

test("the product demo no longer carries the film", async ({ page }) => {
  await page.goto("/?tab=demo");
  await expect(page.getByTestId("product-demo")).toBeVisible();
  await expect(page.locator("[data-video-state]")).toHaveCount(0);
  await expect(page.locator(".video-card")).toHaveCount(0);
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(page.locator("video")).toHaveCount(0);
});

test("the film tab renders the bundled local walkthrough by default", async ({ page }) => {
  test.skip(Boolean(process.env.NEXT_PUBLIC_DEMO_VIDEO_URL), "This assertion is for the default bundled film");
  await page.goto("/?tab=video");
  const frame = page.locator("[data-video-state]");
  await expect(frame).toHaveAttribute("data-video-state", "native");
  await expect(frame.locator("video")).toHaveAttribute("aria-label", "Platform 10 backend walkthrough");
  await expect(frame.locator("video")).toHaveAttribute("preload", "metadata");
  await expect(frame.locator("video")).toHaveAttribute("poster", /platform-10-demo-poster\.svg$/);
  await expect(frame.locator("source")).toHaveAttribute("src", /platform-10-demo-round2\.mp4$/);
});

test("configured direct video renders the native player", async ({ page }) => {
  test.skip(!process.env.NEXT_PUBLIC_DEMO_VIDEO_URL, "Run against an export built with a configured demo video");
  await page.route("https://media.example/**", (route) => route.abort());
  await page.goto("/?tab=video");
  const frame = page.locator("[data-video-state]");
  await expect(frame).toHaveAttribute("data-video-state", "native");
  await expect(frame.locator("video")).toHaveAttribute("aria-label", "Platform 10 backend walkthrough");
  await expect(frame.locator("source")).toHaveAttribute("src", process.env.NEXT_PUBLIC_DEMO_VIDEO_URL!);
});

test("the film tab guides the evaluator back to the interactive demo", async ({ page }) => {
  await page.goto("/?tab=video");
  await expect(page.getByRole("heading", { name: "Three things to watch for" })).toBeVisible();
  await page.getByRole("button", { name: "Open interactive demo" }).click();
  await expect(page).toHaveURL(/tab=demo/);
  await expect(page.getByTestId("product-demo")).toBeVisible();
});

test("the product demo exposes a visible GitHub repo button", async ({ page }) => {
  await page.goto("/?tab=demo");
  const repoLink = page.getByRole("link", { name: "View GitHub repo" });
  await expect(repoLink).toBeVisible();
  await expect(repoLink).toHaveAttribute("href", "https://github.com/vireshsolanki/irctc-tatkal-revamp");
});

test("the product thinking tab leads with the thesis and links to the demo", async ({ page }) => {
  await page.goto("/?tab=thinking");
  await expect(page.getByTestId("product-thinking")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Tatkal is a typing race/ })).toBeVisible();
  await expect(page.getByTestId("product-thinking")).toContainText("2 lakh");
  await page.getByRole("button", { name: "See the new journey" }).click();
  await expect(page).toHaveURL(/tab=demo/);
  await expect(page.getByTestId("product-demo")).toBeVisible();
});

test("the before-and-after emotion graphs ship expandable table fallbacks", async ({ page }) => {
  await page.goto("/?tab=thinking");
  const plots = page.locator(".emotion-plot");
  await expect(plots).toHaveCount(2);
  await expect(plots.first()).toHaveAttribute("aria-label", /minus five/);
  await expect(plots.nth(1)).toHaveAttribute("aria-label", /plus two and plus four/);
  await expect(page.locator(".emotion-point")).toHaveCount(17);

  const fallback = page.locator("details.chart-data").first();
  const afterFallback = page.locator("details.chart-data").nth(1);
  await expect(fallback.getByText("Read the chart as a table")).toBeVisible();
  await expect(afterFallback.getByText("Read the after-journey as a table")).toBeVisible();
  expect(await isOpen(fallback)).toBe(false);

  await fallback.locator("summary").click();
  expect(await isOpen(fallback)).toBe(true);
  await expect(fallback.locator("li")).toHaveCount(11);
  await expect(fallback.locator("li").first()).toBeVisible();
  await expect(fallback.locator("li").filter({ hasText: "The window opens" })).toContainText("-5");
  await afterFallback.locator("summary").click();
  await expect(afterFallback.locator("li")).toHaveCount(6);
  await expect(afterFallback.locator("li").filter({ hasText: "Clear miss + options" })).toContainText("≈0");
});

test("the product thinking tab states the anti-persona test, the measures and the limits", async ({ page }) => {
  await page.goto("/?tab=thinking");

  const agentTest = page.getByTestId("agent-test");
  await expect(agentTest).toBeVisible();
  await expect(agentTest.getByRole("heading", { name: "Does this actually hurt the agent shop?" })).toBeVisible();
  await expect(agentTest.locator(".agent-test-row")).toHaveCount(5);
  await expect(agentTest.locator(".agent-test-row.hurts-most")).toContainText("Randomized admission, not first-come");

  const measures = page.getByTestId("fairness-measures");
  await expect(measures).toBeVisible();
  await expect(measures.getByRole("heading", { name: "How we would know this worked" })).toBeVisible();
  await expect(measures.locator(".measure-card")).toHaveCount(6);
  await expect(measures.locator(".measure-card.primary")).toHaveCount(1);
  await expect(measures).toContainText("resale premium");

  const limits = page.getByTestId("known-limits");
  await expect(limits).toBeVisible();
  await expect(limits.getByRole("heading", { name: "What we are deliberately not solving" })).toBeVisible();
  await expect(limits.locator(".limit-card")).toHaveCount(6);
  await expect(limits).toContainText("Scarcity is real. A typing race is a choice.");
});

test("the engineering blog tab summarizes the measured system, environment and doc map", async ({ page }) => {
  await page.goto("/?tab=engineering");
  const blog = page.getByTestId("engineering-blog");
  await expect(blog).toBeVisible();
  await expect(blog.getByRole("heading", { name: "Engineering proof, not a vibes deck." })).toBeVisible();
  await expect(blog).toContainText("Measured on Friday, August 28, 2026");
  await expect(blog).toContainText("89.14 ns/op");
  await expect(blog).toContainText("0 overlaps");

  const docMap = page.getByTestId("engineering-doc-map");
  await expect(docMap).toBeVisible();
  await expect(docMap.locator("article")).toHaveCount(9);
  await expect(docMap).toContainText("docs/09-engineering.md");
  await expect(docMap).toContainText("docs/08-bot-defence.md");
});

test("the tour opens a Driver.js popover and Escape closes it", async ({ page }) => {
  await page.goto("/?tab=demo");
  await page.locator("button.tour-button").click();
  const popover = page.locator(".driver-popover.platform-tour");
  await expect(popover).toBeVisible();
  await expect(popover).toHaveAttribute("role", "dialog");
  await expect(page.locator("body")).toHaveClass(/driver-active/);
  await expectRealHighlight(page);

  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveClass(/driver-active/);
  await expect(page.locator(".driver-active-element")).toHaveCount(0);
});

test("the tour starts from a non-demo tab and still highlights a real element", async ({ page }) => {
  await page.goto("/?tab=thinking");
  await page.locator("button.tour-button").click();
  await expect(page.locator(".driver-popover.platform-tour")).toBeVisible();
  await expectRealHighlight(page);
  await page.keyboard.press("Escape");
  await expect(page.locator(".driver-popover.platform-tour")).toHaveCount(0);
});

test("the ?tour=1 deep link starts the tour without a click", async ({ page }) => {
  await page.goto("/?tab=demo&tour=1");
  await expect(page.locator(".driver-popover.platform-tour")).toBeVisible();
  await expectRealHighlight(page);
  await page.keyboard.press("Escape");
  await expect(page.locator(".driver-popover.platform-tour")).toHaveCount(0);
});

test("every tour step highlights an element that really exists", async ({ page }) => {
  // Driver.js only commits its active-element bookkeeping once the step transition ends, so clicking Next faster
  // than the animation leaves stale highlight classes behind. Reduced motion disables that animation and makes
  // every step individually observable.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?tab=demo");
  await page.locator("button.tour-button").click();
  const popover = page.locator(".driver-popover.platform-tour");

  let visited = 0;
  for (let guard = 0; guard < 24; guard += 1) {
    await expect(popover).toBeVisible();
    await expectRealHighlight(page);
    visited += 1;
    const nextButton = popover.locator(".driver-popover-next-btn");
    const isFinalStep = await nextButton.evaluate((element) => element.classList.contains("driver-popover-done-btn"));
    await nextButton.click();
    if (isFinalStep) break;
  }

  expect(visited).toBeGreaterThan(1);
  await expect(popover).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveClass(/driver-active/);
});

test("keyboard focus is visible and navigation is semantic", async ({ page }) => {
  await page.goto("/?tab=demo");
  // toBeFocused also requires document.hasFocus(), which is briefly false for a freshly navigated headless page.
  await page.bringToFront();
  await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
  const focusOutline = await page.getByRole("button", { name: "System explorer" }).evaluate((element) => getComputedStyle(element, ":focus-visible").outlineStyle);
  expect(focusOutline).not.toBe("none");
});

test.describe("reduced motion", () => {
  // Playwright 1.62 exposes reducedMotion through contextOptions rather than as a top-level test option.
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("reduced motion keeps the experience operable", async ({ page }) => {
    await page.goto("/?tab=demo&scenario=happy-path");
    await page.getByRole("button", { name: "Play scenario" }).click();
    await expect(page.getByTestId("scenario-result")).toBeVisible({ timeout: 10000 });
    const duration = await page.locator(".scenario-result").evaluate((element) => getComputedStyle(element).animationDuration);
    expect(["0.00001s", "1e-05s", "0s"]).toContain(duration);
  });

  test("reduced motion runs the tour without Driver.js animation", async ({ page }) => {
    await page.goto("/?tab=demo");
    await page.getByRole("button", { name: "Take the tour" }).click();
    await expect(page.locator(".driver-popover.platform-tour")).toBeVisible();
    await expect(page.locator("body")).toHaveClass(/driver-simple/);
    await expect(page.locator("body")).not.toHaveClass(/driver-fade/);
    await page.keyboard.press("Escape");
    await expect(page.locator(".driver-popover.platform-tour")).toHaveCount(0);
  });
});

for (const width of [375, 768, 1440]) {
  for (const surface of surfaces) {
    test(`the ${surface.name} layout fits ${width}px without page overflow`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(surface.url);
      await expect(page.getByTestId(surface.testId)).toBeVisible();
      const dimensions = await pageWidths(page);
      expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client + 1);
    });
  }
}

test("the static showcase never calls an API, localhost, or backend origin", async ({ page }) => {
  const forbidden: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (/\/api(?:\/|\?|$)/.test(url) || /localhost/i.test(url) || /:8080|backend/i.test(url)) forbidden.push(url);
  });
  await page.goto("/?tab=demo&scenario=happy-path");
  await page.getByRole("button", { name: "Play scenario" }).click();
  await expect(page.getByTestId("scenario-result")).toBeVisible({ timeout: 10000 });
  await page.getByRole("button", { name: "The app" }).click();
  await expect(page.getByTestId("app-tour")).toBeVisible();
  await page.getByRole("button", { name: "Product thinking" }).click();
  await expect(page.getByTestId("product-thinking")).toBeVisible();
  await page.getByRole("button", { name: "Engineering blog" }).click();
  await expect(page.getByTestId("engineering-blog")).toBeVisible();
  await page.getByRole("button", { name: "Demo film" }).click();
  await expect(page.getByTestId("video-page")).toBeVisible();
  await page.getByRole("button", { name: "System explorer" }).click();
  await page.getByRole("button", { name: /Payments/ }).click();
  expect(forbidden).toEqual([]);
});

test("the app tab shows seven real screens", async ({ page }) => {
  await page.goto("/?tab=app");
  await expect(page.locator(".screen-steps > li")).toHaveCount(7);
  const images = page.locator(".screen-frame img");
  const count = await images.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const img = images.nth(i);
    const alt = await img.getAttribute("alt");
    const src = await img.getAttribute("src");
    expect(alt).toBeTruthy();
    expect(src).toContain("/screens/");
  }
  await page.getByRole("button", { name: "See the full diagram" }).click();
  await expect(page).toHaveURL(/section=planner/);
  await expect(page.getByTestId("planner-section")).toBeVisible();
});

test("the AWS proof tab leads with the outage test and its results", async ({ page }) => {
  await page.goto("/?tab=proof");
  const chaos = page.getByTestId("chaos-highlight");
  await expect(chaos.getByRole("heading", { name: "We switched the databases off. On purpose. Mid-run." })).toBeVisible();
  await expect(chaos.locator(".chaos-results article")).toHaveCount(3);
  await expect(chaos.locator(".chaos-results strong").first()).toHaveText("5,000 / 5,000");
  await expect(chaos).toContainText("revoke-security-group-ingress");
  await expect(page.getByRole("heading", { name: "50,000 people at once. Zero errors. No seat sold twice." })).toBeVisible();
  const reports = page.getByTestId("reports-link");
  await expect(reports).toBeVisible();
  await expect(reports).toHaveAttribute("href", /\/tree\/main\/reports$/);
});

test("the app tab lists the drill numbers and the honesty split", async ({ page }) => {
  await page.goto("/?tab=app");
  await expect(page.locator(".numbers-grid article")).toHaveCount(6);
  await expect(page.getByText("Seats sold twice")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Simulated" })).toBeVisible();
});
