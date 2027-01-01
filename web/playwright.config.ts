import { defineConfig } from "@playwright/test";

const url = process.env.E2E_URL ?? "http://localhost:3000";

/** Runs in the Chrome already installed on this computer. Each test gets its own fresh demo data. */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  outputDir: "node_modules/.cache/playwright",
  use: { baseURL: url, channel: "chrome", viewport: { width: 1440, height: 900 }, locale: "en-GB", timezoneId: "Europe/London", screenshot: "only-on-failure" },
  webServer: { command: "npm run dev", url, reuseExistingServer: true, timeout: 120_000 },
});
