import { z } from "zod";

// True for a time zone name JavaScript knows (IANA names such as "Asia/Kolkata" or "UTC").
function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// The current IANA name for a time zone, so an old alias works in PostgreSQL too: browsers may
// send "Asia/Calcutta" (Chrome on Windows), which some PostgreSQL builds don't know, while
// "Asia/Kolkata" works everywhere. Temporal treats two names as equal when they are the same zone.
const primaryNames = new Map<string, string>();
function primaryTimeZone(value: string) {
  const known = primaryNames.get(value);
  if (known) return known;
  const zone = new Temporal.ZonedDateTime(0n, value);
  const primary =
    Intl.supportedValuesOf("timeZone").find((name) =>
      zone.equals(new Temporal.ZonedDateTime(0n, name)),
    ) ?? value;
  primaryNames.set(value, primary);
  return primary;
}

// GET /api/dashboard?timeZone=Asia/Kolkata: the viewer's time zone, so "a day" in the chart is
// their day. Defaults to UTC.
// Keep in sync with the call in client/src/lib/dashboard.ts.
export const dashboardQuerySchema = z.object({
  timeZone: z
    .string({ error: "Unknown time zone." })
    .max(64, { error: "Unknown time zone." })
    .refine(isTimeZone, { error: "Unknown time zone." })
    .transform(primaryTimeZone)
    .default("UTC"),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
