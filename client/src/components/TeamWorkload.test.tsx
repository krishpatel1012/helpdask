import { screen, within } from "@testing-library/react";
import type { AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import type { TeamWorkload as Workload } from "../lib/dashboard";
import { renderWithQueryClient } from "../test/render";
import { TeamWorkload } from "./TeamWorkload";

const workload: Workload = {
  agents: [
    { id: "u-priya", name: "Priya", openTickets: 7, resolvedThisWeek: 3 },
    { id: "u-ben", name: "Ben", openTickets: 1, resolvedThisWeek: 0 },
  ],
  unassignedOpen: 4,
};

function renderPanel(data: Workload) {
  const get = vi.spyOn(api, "get").mockResolvedValue({ data } as AxiosResponse);
  renderWithQueryClient(<TeamWorkload />, { route: "/" });
  return get;
}

describe("TeamWorkload", () => {
  it("lists each agent's numbers, then the unassigned tickets", async () => {
    const get = renderPanel(workload);

    const table = await screen.findByRole("table", { name: "Team workload" });
    const rows = within(table)
      .getAllByRole("row")
      .map((row) => [...row.children].map((cell) => cell.textContent));
    expect(rows).toEqual([
      ["Agent", "Open", "Resolved this week"],
      ["Priya", "7", "3"],
      ["Ben", "1", "0"],
      ["Unassigned", "4", "—"],
    ]);
    expect(get).toHaveBeenCalledWith("/dashboard/workload", {
      params: { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      signal: expect.any(AbortSignal),
    });
  });

  it("links names to all their tickets and open counts to the open ones", async () => {
    renderPanel(workload);
    await screen.findByRole("table");

    const href = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
    expect(href("Priya")).toBe("/tickets?assignee=u-priya");
    expect(href("Priya: 7 open tickets")).toBe("/tickets?assignee=u-priya&status=Open");
    expect(href("Ben: 1 open ticket")).toBe("/tickets?assignee=u-ben&status=Open");
    expect(href("Unassigned")).toBe("/tickets?assignee=none&status=Open");
    expect(href("Unassigned: 4 open tickets")).toBe("/tickets?assignee=none&status=Open");
  });

  it("shows a placeholder while loading", () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<TeamWorkload />, { route: "/" });

    expect(screen.getByRole("status", { name: "Loading the team workload" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows an error when loading fails", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Network Error"));
    renderWithQueryClient(<TeamWorkload />, { route: "/" });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load the team workload. Please try again.",
    );
  });

  it("says when there are no agents", async () => {
    renderPanel({ agents: [], unassignedOpen: 0 });
    expect(await screen.findByText("No agents yet.")).toBeInTheDocument();
  });
});
