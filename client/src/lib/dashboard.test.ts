import type { AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "./api";
import { chartTicks, fetchDashboard, formatDay, formatDuration } from "./dashboard";

describe("formatDuration", () => {
  it.each([
    [null, "—"],
    [0, "0s"],
    [45, "45s"],
    [12 * 60 + 30, "12m"],
    [3600, "1h"],
    [3 * 3600 + 20 * 60, "3h 20m"],
    [86400, "1d"],
    [2 * 86400 + 4 * 3600 + 59 * 60, "2d 4h"],
  ])("formats %j as %s", (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });
});

describe("chartTicks", () => {
  it.each([
    [0, [0, 1]],
    [1, [0, 1]],
    [3, [0, 1, 2, 3]],
    [14, [0, 5, 10, 15]],
    [40, [0, 10, 20, 30, 40]],
    [137, [0, 50, 100, 150]],
  ])("for a tallest bar of %i gives %j", (max, ticks) => {
    expect(chartTicks(max)).toEqual(ticks);
  });
});

describe("formatDay", () => {
  it("reads the date as a local day, never the day before", () => {
    expect(formatDay("2026-12-01")).toBe(
      new Date(2026, 11, 1).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    );
  });
});

describe("fetchDashboard", () => {
  it("sends the browser's time zone", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: {} } as AxiosResponse);

    await fetchDashboard();

    expect(get).toHaveBeenCalledWith("/dashboard", {
      params: { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      signal: undefined,
    });
  });
});
