import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineConfig, devices } from "@playwright/test";

const CLIENT_PORT = 5190;

function loadTestEnv() {
  try {
    return parseEnv(readFileSync("server/.env.test", "utf8")) as Record<string, string>;
  } catch (cause) {
    throw new Error("Cannot read server/.env.test. Copy server/.env.test.example to create it.", {
      cause,
    });
  }
}

function htmlReportOpen(): "always" | "never" | "on-failure" {
  const value = process.env.PLAYWRIGHT_HTML_OPEN;
  if (value === "always" || value === "never" || value === "on-failure") return value;
  return process.env.CI ? "never" : "always";
}

// Passed to the server as real environment variables, which win over server/.env.
const testEnv = loadTestEnv();
const apiUrl = `http://localhost:${testEnv.PORT}`;

export default defineConfig({
  testDir: "./e2e",
  // All tests share one server and one database, so run them one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // The HTML report goes to e2e-report/ (git-ignored). After a local run Playwright serves it,
  // prints its link (http://localhost:9323) and opens it; Ctrl+C ends the command.
  // PLAYWRIGHT_HTML_OPEN=never (and CI) skips that; `bun run test:e2e:report` opens it later.
  // allure-playwright writes raw results to allure-results/ (git-ignored).
  reporter: [
    ["list"],
    ["html", { open: htmlReportOpen(), outputFolder: "e2e-report", port: 9323 }],
    ["allure-playwright"],
  ],
  use: {
    baseURL: `http://localhost:${CLIENT_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Own ports, and never reuse a running server: it could be using the development database.
  webServer: [
    {
      name: "server",
      // Empties the test database and seeds the admin before every run.
      command: "bun src/reset-test-db.ts && bun src/seed.ts && bun src/index.ts",
      cwd: "server",
      // Playwright defaults NODE_ENV to "test", which relaxes some Better Auth checks.
      // AUTO_RESOLVE off: server/.env may turn it on, which would hide new tickets and call
      // the real AI. GROQ_API_KEY blank for the same reason: Bun would load it from server/.env,
      // and each email without a category would then be classified on the free quota.
      env: { ...testEnv, NODE_ENV: "development", AUTO_RESOLVE: "off", GROQ_API_KEY: "" },
      url: `${apiUrl}/api/health`,
      reuseExistingServer: false,
    },
    {
      name: "client",
      command: `bun --bun vite --port ${CLIENT_PORT}`,
      cwd: "client",
      env: { API_URL: apiUrl, NODE_ENV: "development" },
      url: `http://localhost:${CLIENT_PORT}`,
      reuseExistingServer: false,
    },
  ],
});
