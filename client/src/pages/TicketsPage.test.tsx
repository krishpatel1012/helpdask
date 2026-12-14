import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { type Ticket, TicketStatus } from "../lib/tickets";
import { renderWithQueryClient } from "../test/render";
import { TicketsPage } from "./TicketsPage";

const newest: Ticket = {
  id: 3,
  subject: "Refund for my course",
  studentEmail: "riya@example.com",
  studentName: "Riya Shah",
  status: TicketStatus.Open,
  createdAt: "2026-12-14T11:30:00.000Z",
};
const middle: Ticket = {
  id: 2,
  subject: "Video does not play",
  studentEmail: "sam@example.com",
  studentName: null,
  status: TicketStatus.Resolved,
  createdAt: "2026-12-14T10:00:00.000Z",
};
const oldest: Ticket = {
  id: 1,
  subject: "Where is my certificate?",
  studentEmail: "lee@example.com",
  studentName: "Lee Park",
  status: TicketStatus.Closed,
  createdAt: "2026-12-13T09:15:00.000Z",
};

// Makes GET /api/tickets answer with `tickets`.
function mockTickets(tickets: Ticket[]) {
  return vi
    .spyOn(api, "get")
    .mockResolvedValue({ data: { tickets } } as AxiosResponse<{ tickets: Ticket[] }>);
}

// Renders the page at `route` (the sort is read from the URL).
function renderTicketsPage(route = "/tickets") {
  return renderWithQueryClient(<TicketsPage />, { route });
}

const DEFAULT_PARAMS = { sortBy: "createdAt", sortOrder: "desc" };

// The table row that contains `text` (e.g. a ticket's subject).
function rowWith(text: string) {
  const row = screen.getByText(text).closest("tr");
  if (!row) throw new Error(`No row contains "${text}"`);
  return within(row);
}

describe("TicketsPage", () => {
  it("requests the tickets from GET /api/tickets", async () => {
    const get = mockTickets([newest]);
    renderTicketsPage();

    await screen.findByText(newest.subject);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith("/tickets", {
      params: DEFAULT_PARAMS,
      signal: expect.any(AbortSignal),
    });
  });

  it("shows skeleton rows while the tickets are loading", () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    renderTicketsPage();

    expect(screen.getByRole("heading", { level: 1, name: "Tickets" })).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Tickets" });
    expect(table).toHaveAttribute("aria-busy", "true");
    // Header row + 3 placeholder rows, with no ticket data yet.
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(within(table).queryByText(/@/)).not.toBeInTheDocument();
  });

  it("lists the tickets newest first, in the order the API returns them", async () => {
    mockTickets([newest, middle, oldest]);
    renderTicketsPage();

    const table = await screen.findByRole("table", { name: "Tickets" });
    await within(table).findByText(newest.subject);
    expect(table).toHaveAttribute("aria-busy", "false");
    expect(screen.getByText("Support emails. Click a column heading to sort.")).toBeInTheDocument();

    const headers = within(table).getAllByRole("columnheader").map((th) => th.textContent);
    expect(headers).toEqual(["#", "Subject", "Student", "Status", "Received"]);
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(4);
    expect(rows[1]).toHaveTextContent(newest.subject);
    expect(rows[2]).toHaveTextContent(middle.subject);
    expect(rows[3]).toHaveTextContent(oldest.subject);
  });

  it("shows number, subject, student, status and received time", async () => {
    mockTickets([newest]);
    renderTicketsPage();
    await screen.findByText(newest.subject);

    const row = rowWith(newest.subject);
    expect(row.getByText("3")).toBeInTheDocument();
    expect(row.getByText("Riya Shah")).toBeInTheDocument();
    expect(row.getByText("riya@example.com")).toBeInTheDocument();
    expect(row.getByText("Open")).toBeInTheDocument();
    expect(row.getByText(new Date(newest.createdAt).toLocaleString())).toBeInTheDocument();
  });

  it("shows only the email when the student has no name", async () => {
    mockTickets([middle]);
    renderTicketsPage();
    await screen.findByText(middle.subject);

    const cells = rowWith(middle.subject).getAllByRole("cell");
    expect(cells[2]).toHaveTextContent(/^sam@example\.com$/);
  });

  it("shows each status", async () => {
    mockTickets([newest, middle, oldest]);
    renderTicketsPage();
    await screen.findByText(newest.subject);

    expect(rowWith(newest.subject).getByText("Open")).toBeInTheDocument();
    expect(rowWith(middle.subject).getByText("Resolved")).toBeInTheDocument();
    expect(rowWith(oldest.subject).getByText("Closed")).toBeInTheDocument();
  });

  it("shows a message instead of the table when there are no tickets", async () => {
    mockTickets([]);
    renderTicketsPage();

    expect(await screen.findByText("No tickets yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows an error alert when the tickets cannot be loaded", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Request failed with status code 500"));
    renderTicketsPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load the tickets. Please try again.",
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  describe("sorting", () => {
    // The sort header button for a column, found by its visible title.
    function header(name: string) {
      return screen.getByRole("columnheader", { name });
    }

    it("marks Received as sorted newest first by default", async () => {
      mockTickets([newest]);
      renderTicketsPage();
      await screen.findByText(newest.subject);

      expect(header("Received")).toHaveAttribute("aria-sort", "descending");
      expect(header("Subject")).toHaveAttribute("aria-sort", "none");
    });

    it("asks the server to sort by a column when its heading is clicked, then flips the order", async () => {
      const get = mockTickets([newest, middle, oldest]);
      renderTicketsPage();
      await screen.findByText(newest.subject);

      fireEvent.click(within(header("Subject")).getByRole("button"));
      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith("/tickets", {
          params: { sortBy: "subject", sortOrder: "asc" },
          signal: expect.any(AbortSignal),
        }),
      );
      expect(header("Subject")).toHaveAttribute("aria-sort", "ascending");
      expect(header("Received")).toHaveAttribute("aria-sort", "none");

      fireEvent.click(within(header("Subject")).getByRole("button"));
      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith("/tickets", {
          params: { sortBy: "subject", sortOrder: "desc" },
          signal: expect.any(AbortSignal),
        }),
      );
      expect(header("Subject")).toHaveAttribute("aria-sort", "descending");
    });

    it("sorts the Student column by email and # newest first", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage();
      await screen.findByText(newest.subject);

      fireEvent.click(within(header("Student")).getByRole("button"));
      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith("/tickets", {
          params: { sortBy: "studentEmail", sortOrder: "asc" },
          signal: expect.any(AbortSignal),
        }),
      );

      fireEvent.click(within(header("#")).getByRole("button"));
      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith("/tickets", {
          params: { sortBy: "id", sortOrder: "desc" },
          signal: expect.any(AbortSignal),
        }),
      );
    });

    it("shows the rows in the order the server returns them", async () => {
      mockTickets([oldest, middle, newest]);
      renderTicketsPage("/tickets?sortBy=createdAt&sortOrder=asc");

      const table = await screen.findByRole("table", { name: "Tickets" });
      await within(table).findByText(oldest.subject);
      const rows = within(table).getAllByRole("row");
      expect(rows[1]).toHaveTextContent(oldest.subject);
      expect(rows[3]).toHaveTextContent(newest.subject);
      expect(header("Received")).toHaveAttribute("aria-sort", "ascending");
    });

    it("uses the sort from the URL", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage("/tickets?sortBy=status&sortOrder=asc");
      await screen.findByText(newest.subject);

      expect(get).toHaveBeenCalledWith("/tickets", {
        params: { sortBy: "status", sortOrder: "asc" },
        signal: expect.any(AbortSignal),
      });
      expect(header("Status")).toHaveAttribute("aria-sort", "ascending");
    });

    it("falls back to newest first when the URL has an invalid sort", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage("/tickets?sortBy=password&sortOrder=sideways");
      await screen.findByText(newest.subject);

      expect(get).toHaveBeenCalledWith("/tickets", {
        params: DEFAULT_PARAMS,
        signal: expect.any(AbortSignal),
      });
    });
  });
});
