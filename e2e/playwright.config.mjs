import { defineConfig, devices } from "./playwright.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runtimeConfig } from "./support/config.mjs";

const config = runtimeConfig();
const configDir = path.dirname(fileURLToPath(import.meta.url));
const artifactsDir = path.join(configDir, "artifacts");

export default defineConfig({
  testDir: path.join(configDir, "tests"),
  testMatch: "**/*.spec.mjs",
  outputDir: path.join(artifactsDir, "test-results"),
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: path.join(artifactsDir, "playwright-report") }],
    ["json", { outputFile: path.join(artifactsDir, "results.json") }],
    ["junit", { outputFile: path.join(artifactsDir, "results.xml") }],
  ],
  use: {
    baseURL: config.webBaseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
      },
    },
  ],
});
