import * as Sentry from "@sentry/bun";

// Error reporting with Sentry. Loaded before anything else with `bun --preload` (the dev and
// start scripts), so Sentry can hook into Express. Without SENTRY_DSN nothing is sent.
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV ?? "development",
  // Sentry 11 collects everything by default. Keep it to the error and its stack: no session
  // cookies, IPs, request bodies or AI prompts (tickets hold students' names and emails).
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: {
      request: { deny: ["forwarded", "-ip", "remote-", "via", "-user", "cookie", "authorization", "x-webhook-secret"] },
      response: { deny: ["forwarded", "-ip", "remote-", "via", "-user", "set-cookie"] },
    },
    httpBodies: [],
    urlQueryParams: false,
    genAI: { inputs: false, outputs: false },
    databaseQueryData: false,
  },
  integrations: [
    // app.ts's error handler reports Express errors itself: this integration captures nothing
    // on Bun 1.4.5 and would report them twice on newer versions.
    Sentry.expressIntegration({ shouldHandleError: false }),
    // Errors the app handles itself (failed AI calls answered with 503, failed job queuing)
    // are only logged with console.error; report those too.
    Sentry.captureConsoleIntegration({ levels: ["error"] }),
  ],
});
