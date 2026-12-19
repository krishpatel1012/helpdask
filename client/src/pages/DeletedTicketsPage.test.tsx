import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { type DeletedTicket, TicketStatus } from "../lib/tickets";
import { renderWithQueryClient } from "../test/render";
import { DeletedTicketsPage } from "./DeletedTicketsPage";

function deleted(id: number): DeletedTicket {
  return {
    id,
    subject: `Subject ${id}`,
    studentEmail: `student${id}@example.com`,
    studentName: "Riya Shah",
    status: TicketStatus.Closed,
    category: null,
    createdAt: "2026-12-14T11:30:00.000Z",
    deletedAt: "2026-12-19T06:00:00.000Z",
  };
}

// GET /tickets/deleted answers from `tickets` (changed by the test), 20 per page.
function mockList(tickets: DeletedTicket[]) {
  return vi.spyOn(api, "get").mockImplementation(async (_url, config) => {
    const { page } = config?.params as { page: number };
    const start = (page - 1) * 20;
    return {
      data: { tickets: tickets.slice(start, start + 20), total: tickets.length },
    } as AxiosResponse;
  });
}

const render = (route = "/deleted-tickets") =>
  renderWithQueryClient(<DeletedTicketsPage />, { route });

const restoreButton = (id: number) =>
  screen.findByRole("button", { name: `Restore ticket #${id}` });

describe("DeletedTicketsPage", () => {
  it("lists the deleted tickets", async () => {
    const get = mockList([deleted(7)]);
    render();

    expect(await screen.findByText("Subject 7")).toBeInTheDocument();
    expect(screen.getByText("Riya Shah")).toBeInTheDocument();
    expect(screen.getByText("student7@example.com")).toBeInTheDocument();
    expect(screen.getByText("Closed")).toBeInTheDocument();
    expect(
      screen.getByText(new Date("2026-12-19T06:00:00.000Z").toLocaleString()),
    ).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/tickets/deleted", {
      params: { page: 1, pageSize: 20 },
      signal: expect.any(AbortSignal),
    });
  });

  it("shows skeleton rows while loading", () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    render();
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  });

  it("says when there are none, and when loading fails", async () => {
    mockList([]);
    const { unmount } = render();
    expect(await screen.findByText("No deleted tickets.")).toBeInTheDocument();
    unmount();

    vi.spyOn(api, "get").mockRejectedValue(new Error("Network Error"));
    render();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load the deleted tickets.",
    );
  });

  it("restores a ticket, which then leaves the list", async () => {
    const tickets = [deleted(8), deleted(7)];
    mockList(tickets);
    const post = vi.spyOn(api, "post").mockImplementation(async () => {
      tickets.splice(1, 1);
      return { status: 204 } as AxiosResponse;
    });
    render();
    fireEvent.click(await restoreButton(7));

    await waitFor(() => expect(screen.queryByText("Subject 7")).not.toBeInTheDocument());
    expect(screen.getByText("Subject 8")).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith("/tickets/7/restore");
  });

  it("keeps the ticket and shows an error when restoring fails", async () => {
    mockList([deleted(7)]);
    vi.spyOn(api, "post").mockRejectedValue(new Error("Network Error"));
    render();
    fireEvent.click(await restoreButton(7));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not restore ticket #7. Please try again.",
    );
    expect(await restoreButton(7)).toBeEnabled();
  });

  it("pages through the list, and goes back a page when the last one empties", async () => {
    const tickets = Array.from({ length: 21 }, (_, index) => deleted(100 - index));
    mockList(tickets);
    vi.spyOn(api, "post").mockImplementation(async () => {
      tickets.pop();
      return { status: 204 } as AxiosResponse;
    });
    render();
    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    fireEvent.click(await restoreButton(80));

    expect(await screen.findByText("Subject 100")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Subject 80")).not.toBeInTheDocument());
    // Page 1 comes from the cache first, with the old total, until it is refreshed.
    await waitFor(() => expect(screen.queryByText(/^Page/)).not.toBeInTheDocument());
  });
});
