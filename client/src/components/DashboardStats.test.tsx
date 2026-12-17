import { screen, within } from "@testing-library/react";
import type { AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import type { DashboardStats as Stats } from "../lib/dashboard";
import { renderWithQueryClient } from "../test/render";
import { DashboardStats } from "./DashboardStats";

const stats: Stats = {
  totalTickets: 1250,
  openTickets: 42,
  myOpenTickets: 3,
  resolvedByAi: 300,
  resolvedByAiPercent: 24,
  averageResolutionSeconds: 3 * 3600 + 20 * 60,
  ticketsPerDay: [],
};

function mockDashboard(data: Stats) {
  return vi.spyOn(api, "get").mockResolvedValue({ data } as AxiosResponse<Stats>);
}

// The number shown on the card labelled `label`.
async function valueOf(label: string) {
  return within(await screen.findByRole("group", { name: label })).getByRole("paragraph")
    .textContent;
}

describe("DashboardStats", () => {
  it("shows a placeholder while loading", () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<DashboardStats />, { route: "/" });

    expect(screen.getByRole("status", { name: "Loading the dashboard" })).toBeInTheDocument();
  });

  it("shows every number from GET /api/dashboard", async () => {
    const get = mockDashboard(stats);
    renderWithQueryClient(<DashboardStats />, { route: "/" });

    expect(await valueOf("Total tickets")).toBe((1250).toLocaleString());
    expect(await valueOf("Open tickets")).toBe("42");
    expect(await valueOf("Resolved automatically")).toBe("300");
    expect(
      within(screen.getByRole("group", { name: "Resolved automatically" })).getByText(
        "24% of all tickets",
      ),
    ).toBeInTheDocument();
    expect(await valueOf("Average resolution time")).toBe("3h 20m");
    expect(get).toHaveBeenCalledWith("/dashboard", {
      params: { timeZone: expect.any(String) },
      signal: expect.any(AbortSignal),
    });
  });

  it("links the open count to the open tickets", async () => {
    mockDashboard(stats);
    renderWithQueryClient(<DashboardStats />, { route: "/" });

    expect(await screen.findByRole("link", { name: "View open tickets" })).toHaveAttribute(
      "href",
      "/tickets?status=Open",
    );
  });

  it("links the automatic count to the tickets resolved automatically", async () => {
    mockDashboard(stats);
    renderWithQueryClient(<DashboardStats />, { route: "/" });

    expect(
      await screen.findByRole("link", { name: "View tickets resolved automatically" }),
    ).toHaveAttribute("href", "/tickets?resolvedBy=ai");
  });

  it("shows a dash for the average when nothing is resolved yet", async () => {
    mockDashboard({ ...stats, averageResolutionSeconds: null });
    renderWithQueryClient(<DashboardStats />, { route: "/" });

    expect(await valueOf("Average resolution time")).toBe("—");
  });

  it("shows an error when the numbers can't be loaded", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Request failed with status code 500"));
    renderWithQueryClient(<DashboardStats />, { route: "/" });

    expect(await screen.findByText("Could not load the dashboard. Please try again.")).toBeInTheDocument();
  });
});
