import { app } from "./app";
import { startJobs, stopJobs } from "./lib/jobs";

const port = Number(process.env.PORT ?? 3000);

await startJobs();

const server = app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

// Let running jobs finish (pg-boss waits up to 30 s) before the process exits.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    server.close();
    await stopJobs();
    process.exit(0);
  });
}
