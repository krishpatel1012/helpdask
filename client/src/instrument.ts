import * as Sentry from "@sentry/react";

// Error reporting with Sentry. Imported first in main.tsx. Without VITE_SENTRY_DSN nothing is
// sent (e.g. in development and tests).
Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.MODE,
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
});
