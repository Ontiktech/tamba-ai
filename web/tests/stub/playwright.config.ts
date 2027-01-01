import { defineConfig } from "@playwright/test";

/** Needs the build made by `npm run stub:build`. */
export default defineConfig({
  testDir: ".",
  reporter: "list",
  outputDir: "../../node_modules/.cache/playwright-stub",
  use: { baseURL: "http://localhost:3010", channel: "chrome", viewport: { width: 1440, height: 900 }, locale: "en-GB", timezoneId: "Europe/London" },
  webServer: [
    { command: "node server.mjs", url: "http://localhost:4010/account", reuseExistingServer: false },
    { command: "npx next start -p 3010", cwd: "../..", url: "http://localhost:3010", env: { NEXT_DIST_DIR: ".next-stub" }, reuseExistingServer: false },
  ],
});
