import { z } from "zod";

// True for a time zone name both JavaScript and PostgreSQL know (IANA names such as
// "Asia/Kolkata" or "UTC").
function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// GET /api/dashboard?timeZone=Asia/Kolkata: the viewer's time zone, so "a day" in the chart is
// their day. Defaults to UTC.
// Keep in sync with the call in client/src/lib/dashboard.ts.
export const dashboardQuerySchema = z.object({
  timeZone: z
    .string({ error: "Unknown time zone." })
    .max(64, { error: "Unknown time zone." })
    .refine(isTimeZone, { error: "Unknown time zone." })
    .default("UTC"),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
