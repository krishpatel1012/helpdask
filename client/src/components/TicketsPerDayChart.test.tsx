import { screen, within } from "@testing-library/react";
import type { AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import type { DashboardStats } from "../lib/dashboard";
import { renderWithQueryClient } from "../test/render";
import { TicketsPerDayChart } from "./TicketsPerDayChart";

// 30 days ending 2026-12-16; 3 tickets on Dec 10, 1 on Dec 16, none on the others.
const ticketsPerDay = Array.from({ length: 30 }, (_, i) => {
  const date = new Date(2026, 10, 17 + i);
  const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return { date: iso, count: iso === "2026-12-10" ? 3 : iso === "2026-12-16" ? 1 : 0 };
});

const stats: DashboardStats = {
  totalTickets: 4,
  openTickets: 4,
  myOpenTickets: 1,
  resolvedByAi: 0,
  resolvedByAiPercent: 0,
  averageResolutionSeconds: null,
  ticketsPerDay,
};

describe("TicketsPerDayChart", () => {
  it("shows a placeholder while loading", () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<TicketsPerDayChart />);

    expect(screen.getByRole("status", { name: "Loading the chart" })).toBeInTheDocument();
  });

  it("draws one bar per day, as tall as its share of the axis", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ data: stats } as AxiosResponse<DashboardStats>);
    renderWithQueryClient(<TicketsPerDayChart />);

    const days = await screen.findAllByTestId("chart-day");
    expect(days).toHaveLength(30);
    // The axis goes 0, 1, 2, 3: Dec 10 (3) fills it, Dec 16 (1) is a third.
    const height = (index: number) => (days[index]!.firstElementChild as HTMLElement).style.height;
    expect(height(23)).toBe("100%");
    expect(height(29)).toBe(`${(1 / 3) * 100}%`);
    expect(height(0)).toBe("0%");
  });

  it("gives screen readers the numbers as a table", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ data: stats } as AxiosResponse<DashboardStats>);
    renderWithQueryClient(<TicketsPerDayChart />);

    const table = await screen.findByRole("table", { name: "New tickets, last 30 days" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(31);
    const dec10 = new Date(2026, 11, 10).toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
    expect(within(table).getByRole("rowheader", { name: dec10 }).nextSibling).toHaveTextContent("3");
  });

  it("shows nothing when the dashboard fails (the numbers above show the error)", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Request failed with status code 500"));
    const { container } = renderWithQueryClient(<TicketsPerDayChart />);

    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
