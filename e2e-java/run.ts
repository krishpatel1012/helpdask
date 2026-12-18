// Runs the Java tests, then builds their Allure report in e2e-java-report/ and opens it in the
// browser, also when a test failed. Ctrl+C closes the report.
// Run: bun run test:e2e:java (tests + report) or bun run test:e2e:java:report (last report only).
// PLAYWRIGHT_HTML_OPEN=never (and CI) builds the report without opening it, as for test:e2e.
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const RESULTS = "e2e-java/target/allure-results";
const REPORT = "e2e-java-report";
const PORT = 9326;

function allure(...args: string[]) {
  const command = ["--bun", "allure", ...args];
  return spawnSync("bun", command, { cwd: ROOT, stdio: "inherit" }).status ?? 1;
}

function isFree(port: number) {
  return new Promise<boolean>((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
  });
}

// The next one when an older report is still open in another terminal.
async function freePort() {
  let port = PORT;
  while (!(await isFree(port))) port++;
  return port;
}

let status = 0;
if (!process.argv.includes("--report-only")) {
  // If the tests can't even start, don't show the previous results as if they were new.
  rmSync(join(ROOT, RESULTS), { recursive: true, force: true });
  const windows = process.platform === "win32";
  const tests = spawnSync(
    windows ? ".\\mvnw.cmd" : "./mvnw",
    ["--no-transfer-progress", "clean", "test"],
    // Windows only runs .cmd files through a shell.
    { cwd: import.meta.dirname, stdio: "inherit", shell: windows },
  );
  status = tests.status ?? 1;
}

if (!existsSync(join(ROOT, RESULTS))) {
  console.error("There are no test results to report: run `bun run test:e2e:java` (or see above).");
  process.exit(status || 1);
}

console.log("\nBuilding the report...");
const built = allure("generate", RESULTS, "--output", REPORT, "--clean");
if (built !== 0) process.exit(status || built);

if (process.env.PLAYWRIGHT_HTML_OPEN === "never" || process.env.CI) {
  console.log(`The report is in ${REPORT}/. Open it with: bun run test:e2e:java:report`);
} else {
  const port = await freePort();
  console.log(`Opening the report: http://localhost:${port} (Ctrl+C closes it)`);
  allure("open", REPORT, "--host", "127.0.0.1", "--port", String(port));
}
process.exit(status);
