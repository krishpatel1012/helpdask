// The full run: one signed-in session that goes from the login page through every feature
// (e2e-full/). Same servers and test database as playwright.config.ts; its own report,
// e2e-full-report/, which opens in the browser when the run ends (Ctrl+C ends the command).
// Run it with `bun run test:e2e:full`; reopen the report with `bun run test:e2e:full:report`.
import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig({
  ...base,
  testDir: "./e2e-full",
  outputDir: "test-results/full",
  reporter: [
    ["list"],
    [
      "html",
      {
        open: process.env.PLAYWRIGHT_HTML_OPEN === "never" || process.env.CI ? "never" : "always",
        outputFolder: "e2e-full-report",
        port: 9324,
      },
    ],
  ],
  use: { ...base.use, trace: "on", screenshot: "on" },
});
