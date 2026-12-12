import { defineConfig } from "@playwright/test";

// The TV app runs from build/app (npm run build) as a local page, at the TV's 1920 x 1080.
// Locally, PW_CHANNEL=chrome uses the installed Chrome instead of Playwright's own Chromium.
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.js",
  timeout: 60000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    viewport: { width: 1920, height: 1080 },
    channel: process.env.PW_CHANNEL || undefined,
    trace: "off",
    screenshot: "only-on-failure"
  }
});
