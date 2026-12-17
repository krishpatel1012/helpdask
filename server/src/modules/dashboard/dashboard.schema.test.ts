import { describe, expect, test } from "bun:test";
import { dashboardQuerySchema } from "./dashboard.schema";

describe("dashboardQuerySchema", () => {
  test("keeps a current time zone name", () => {
    expect(dashboardQuerySchema.parse({ timeZone: "Asia/Kolkata" })).toEqual({
      timeZone: "Asia/Kolkata",
    });
  });

  test("turns an old alias into the current name, which PostgreSQL knows", () => {
    expect(dashboardQuerySchema.parse({ timeZone: "Asia/Calcutta" }).timeZone).toBe("Asia/Kolkata");
    expect(dashboardQuerySchema.parse({ timeZone: "US/Pacific" }).timeZone).toBe(
      "America/Los_Angeles",
    );
  });

  test("flips the sign of a UTC offset, which PostgreSQL reads as positive = west", () => {
    const zone = (timeZone: string) => dashboardQuerySchema.parse({ timeZone }).timeZone;
    expect(zone("+05:30")).toBe("-05:30");
    expect(zone("+0530")).toBe("-05:30");
    expect(zone("-03")).toBe("+03:00");
    expect(zone("+14:00")).toBe("-14:00");
  });

  test("defaults to UTC", () => {
    expect(dashboardQuerySchema.parse({})).toEqual({ timeZone: "UTC" });
  });

  test("rejects an unknown time zone", () => {
    const result = dashboardQuerySchema.safeParse({ timeZone: "Mars/Olympus" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Unknown time zone.");
  });
});
