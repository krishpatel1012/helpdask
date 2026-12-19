import { fireEvent, screen, within } from "@testing-library/react";
import type { AxiosResponse } from "axios";
import { Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { type Ticket, TicketCategory, type TicketPage, TicketStatus } from "../lib/tickets";
import { renderWithQueryClient } from "../test/render";
import { YourQueue } from "./YourQueue";

const NOW = new Date("2026-12-17T12:00:00.000Z");

const waiting: Ticket = {
  id: 9,
  subject: "Cannot open lesson 4",
  studentEmail: "riya@example.com",
  studentName: "Riya Shah",
  status: TicketStatus.Open,
  category: TicketCategory.TechnicalQuestion,
  // 2 days and 3 hours before NOW.
  createdAt: "2026-12-15T09:00:00.000Z",
};

function mockTickets(tickets: Ticket[], total = tickets.length) {
  return vi
    .spyOn(api, "get")
    .mockResolvedValue({ data: { tickets, total } } as AxiosResponse<TicketPage>);
}

afterEach(() => {
  vi.useRealTimers();
});

describe("YourQueue", () => {
  it("asks for my open tickets, waiting longest first", async () => {
    const get = mockTickets([waiting]);
    renderWithQueryClient(<YourQueue />, { route: "/" });

    await screen.findByText(waiting.subject);
    expect(get).toHaveBeenCalledWith("/tickets", {
      params: {
        assignedTo: "me",
        status: "Open",
        sortBy: "createdAt",
        sortOrder: "asc",
        page: 1,
        pageSize: 5,
      },
      signal: expect.any(AbortSignal),
    });
  });

  it("lists each ticket with its sender and how long it has waited", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    mockTickets([waiting]);
    renderWithQueryClient(<YourQueue />, { route: "/" });

    const list = await screen.findByRole("list", { name: "Your open tickets, waiting longest first" });
    const item = within(list).getByRole("listitem");
    expect(within(item).getByRole("link", { name: waiting.subject })).toHaveAttribute(
      "href",
      "/tickets/9",
    );
    expect(within(item).getByText("Riya Shah")).toBeInTheDocument();
    expect(within(item).getByText("Technical question")).toBeInTheDocument();
    expect(within(item).getByText("Waiting 2d 3h")).toBeInTheDocument();
  });

  it("shows how many are open and links to all of them", async () => {
    mockTickets([waiting], 12);
    renderWithQueryClient(<YourQueue />, { route: "/" });

    expect(await screen.findByText("12")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute(
      "href",
      "/my-tickets?status=Open&sortBy=createdAt&sortOrder=asc",
    );
  });

  it("makes Back to tickets return to my open tickets", async () => {
    // Shows the link state the detail page receives.
    function DetailStub() {
      const { state } = useLocation();
      return <p>from: {String(state?.from)}</p>;
    }
    mockTickets([waiting]);
    renderWithQueryClient(
      <Routes>
        <Route path="/" element={<YourQueue />} />
        <Route path="/tickets/:id" element={<DetailStub />} />
      </Routes>,
      { route: "/" },
    );

    fireEvent.click(await screen.findByRole("link", { name: waiting.subject }));

    expect(
      await screen.findByText("from: /my-tickets?status=Open&sortBy=createdAt&sortOrder=asc"),
    ).toBeInTheDocument();
  });

  it("points to the open tickets when nothing is assigned to me", async () => {
    mockTickets([]);
    renderWithQueryClient(<YourQueue />, { route: "/" });

    expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
    expect(screen.getByText("Nothing open is assigned to you.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View all" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse open tickets" })).toHaveAttribute(
      "href",
      "/tickets?status=Open",
    );
  });

  it("shows placeholder rows while loading", () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<YourQueue />, { route: "/" });

    expect(screen.getByRole("status", { name: "Loading your queue" })).toBeInTheDocument();
  });

  it("shows an error when the tickets can't be loaded", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Network Error"));
    renderWithQueryClient(<YourQueue />, { route: "/" });

    expect(await screen.findByText("Could not load your queue. Please try again.")).toBeInTheDocument();
  });
});
