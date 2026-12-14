import { screen, within } from "@testing-library/react";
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

// The table row that contains `text` (e.g. a ticket's subject).
function rowWith(text: string) {
  const row = screen.getByText(text).closest("tr");
  if (!row) throw new Error(`No row contains "${text}"`);
  return within(row);
}

describe("TicketsPage", () => {
  it("requests the tickets from GET /api/tickets", async () => {
    const get = mockTickets([newest]);
    renderWithQueryClient(<TicketsPage />);

    await screen.findByText(newest.subject);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith("/tickets", { signal: expect.any(AbortSignal) });
  });

  it("shows skeleton rows while the tickets are loading", () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<TicketsPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Tickets" })).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Tickets" });
    expect(table).toHaveAttribute("aria-busy", "true");
    // Header row + 3 placeholder rows, with no ticket data yet.
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(within(table).queryByText(/@/)).not.toBeInTheDocument();
  });

  it("lists the tickets newest first, in the order the API returns them", async () => {
    mockTickets([newest, middle, oldest]);
    renderWithQueryClient(<TicketsPage />);

    const table = await screen.findByRole("table", { name: "Tickets" });
    await within(table).findByText(newest.subject);
    expect(table).toHaveAttribute("aria-busy", "false");
    expect(screen.getByText("Support emails, newest first.")).toBeInTheDocument();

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
    renderWithQueryClient(<TicketsPage />);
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
    renderWithQueryClient(<TicketsPage />);
    await screen.findByText(middle.subject);

    const cells = rowWith(middle.subject).getAllByRole("cell");
    expect(cells[2]).toHaveTextContent(/^sam@example\.com$/);
  });

  it("shows each status", async () => {
    mockTickets([newest, middle, oldest]);
    renderWithQueryClient(<TicketsPage />);
    await screen.findByText(newest.subject);

    expect(rowWith(newest.subject).getByText("Open")).toBeInTheDocument();
    expect(rowWith(middle.subject).getByText("Resolved")).toBeInTheDocument();
    expect(rowWith(oldest.subject).getByText("Closed")).toBeInTheDocument();
  });

  it("shows a message instead of the table when there are no tickets", async () => {
    mockTickets([]);
    renderWithQueryClient(<TicketsPage />);

    expect(await screen.findByText("No tickets yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows an error alert when the tickets cannot be loaded", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Request failed with status code 500"));
    renderWithQueryClient(<TicketsPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load the tickets. Please try again.",
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
