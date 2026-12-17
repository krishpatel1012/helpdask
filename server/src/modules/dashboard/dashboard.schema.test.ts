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

  test("defaults to UTC", () => {
    expect(dashboardQuerySchema.parse({})).toEqual({ timeZone: "UTC" });
  });

  test("rejects an unknown time zone", () => {
    const result = dashboardQuerySchema.safeParse({ timeZone: "Mars/Olympus" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Unknown time zone.");
  });
});
