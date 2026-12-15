import { fireEvent, screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { type Assignee, TicketCategory, type TicketDetail, TicketStatus } from "../lib/tickets";
import { renderWithQueryClient } from "../test/render";
import { TicketDetailPage } from "./TicketDetailPage";

const ticket: TicketDetail = {
  id: 7,
  subject: "Refund for my course",
  studentEmail: "riya@example.com",
  studentName: "Riya Shah",
  status: TicketStatus.Open,
  category: TicketCategory.RefundRequest,
  createdAt: "2026-12-14T11:30:00.000Z",
  updatedAt: "2026-12-15T09:45:00.000Z",
  body: "Hello,\n\nI would like a refund.\n<b>not html</b>",
  assignedTo: null,
};

const asha: Assignee = { id: "user-asha", name: "Asha Agent" };
const ben: Assignee = { id: "user-ben", name: "Ben Agent" };

function renderDetailPage(route = "/tickets/7") {
  return renderWithQueryClient(
    <Routes>
      <Route path="/tickets/:id" element={<TicketDetailPage />} />
    </Routes>,
    { route },
  );
}

function httpError(status: number) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError("Request failed", String(status), config, null, {
    status,
    statusText: "",
    headers: {},
    config,
    data: {},
  });
}

// GET /tickets/assignees answers with `assignees`; GET /tickets/:id with `ticket` (or the
// result of calling it, so a test can change the ticket after a save).
function mockGet(
  ticketResult: TicketDetail | (() => TicketDetail) | Error,
  assignees: Assignee[] | Error = [asha, ben],
) {
  return vi.spyOn(api, "get").mockImplementation(async (url: string) => {
    if (url === "/tickets/assignees") {
      if (assignees instanceof Error) throw assignees;
      return { data: { assignees } } as AxiosResponse;
    }
    if (ticketResult instanceof Error) throw ticketResult;
    const current = typeof ticketResult === "function" ? ticketResult() : ticketResult;
    return { data: { ticket: current } } as AxiosResponse;
  });
}

describe("TicketDetailPage", () => {
  it("requests the ticket from GET /api/tickets/:id", async () => {
    const get = mockGet(ticket);
    renderDetailPage();

    await screen.findByRole("heading", { level: 1, name: ticket.subject });
    expect(get).toHaveBeenCalledWith("/tickets/7", { signal: expect.any(AbortSignal) });
  });

  it("shows a skeleton while the ticket is loading", () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    renderDetailPage();

    expect(screen.getByRole("status", { name: "Loading ticket" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to tickets" })).toHaveAttribute(
      "href",
      "/tickets",
    );
  });

  it("shows the subject, sender, status, category and email text", async () => {
    mockGet(ticket);
    renderDetailPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: ticket.subject }),
    ).toBeInTheDocument();
    expect(screen.getByText("Ticket #7")).toBeInTheDocument();
    expect(screen.getByText("Riya Shah")).toBeInTheDocument();
    expect(screen.getByText("<riya@example.com>")).toBeInTheDocument();
    expect(screen.getByText("Open")).toBeInTheDocument();
    expect(screen.getByText("Refund request")).toBeInTheDocument();
    expect(screen.getByText("Last updated")).toBeInTheDocument();
    expect(screen.getByText(new Date(ticket.updatedAt).toLocaleString())).toBeInTheDocument();
    // The body is shown as text, line breaks and all; HTML-looking text is not rendered.
    expect(screen.getByText(/I would like a refund\./)).toHaveTextContent(
      "Hello, I would like a refund. <b>not html</b>",
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows Uncategorized for a ticket without a category", async () => {
    mockGet({ ...ticket, category: null, studentName: null });
    renderDetailPage();

    expect(await screen.findByText("Uncategorized")).toBeInTheDocument();
    expect(screen.getByText("riya@example.com")).toBeInTheDocument();
  });

  describe("assigned to", () => {
    function assigneeSelect() {
      return screen.getByRole("combobox", { name: "Assigned to" });
    }
    // Opens the select and picks `option`. Base UI only accepts a mouse click on an option
    // that the pointer pressed first.
    async function choose(option: string) {
      await waitFor(() => expect(assigneeSelect()).not.toHaveAttribute("data-disabled"));
      fireEvent.click(assigneeSelect());
      const item = await screen.findByRole("option", { name: option });
      fireEvent.pointerDown(item, { pointerType: "mouse" });
      fireEvent.click(item);
    }

    it("shows Unassigned, or the assignee's name", async () => {
      mockGet({ ...ticket, assignedTo: ben });
      renderDetailPage();

      await screen.findByRole("heading", { level: 1, name: ticket.subject });
      expect(assigneeSelect()).toHaveTextContent("Ben Agent");
    });

    it("lists Unassigned and every agent from GET /api/tickets/assignees", async () => {
      const get = mockGet(ticket);
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });
      expect(assigneeSelect()).toHaveTextContent("Unassigned");

      await waitFor(() => expect(assigneeSelect()).not.toHaveAttribute("data-disabled"));
      fireEvent.click(assigneeSelect());

      const options = await screen.findAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual([
        "Unassigned",
        "Asha Agent",
        "Ben Agent",
      ]);
      expect(get).toHaveBeenCalledWith("/tickets/assignees", { signal: expect.any(AbortSignal) });
    });

    it("assigns the ticket with PATCH /api/tickets/:id", async () => {
      let current: TicketDetail = ticket;
      mockGet(() => current);
      const patch = vi.spyOn(api, "patch").mockImplementation(async () => {
        current = { ...ticket, assignedTo: asha };
        return { data: { ticket: current } } as AxiosResponse;
      });
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });

      await choose("Asha Agent");

      expect(patch).toHaveBeenCalledWith("/tickets/7", { assignedToId: "user-asha" });
      await waitFor(() => expect(assigneeSelect()).toHaveTextContent("Asha Agent"));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("unassigns the ticket with null", async () => {
      let current: TicketDetail = { ...ticket, assignedTo: ben };
      mockGet(() => current);
      const patch = vi.spyOn(api, "patch").mockImplementation(async () => {
        current = { ...ticket, assignedTo: null };
        return { data: { ticket: current } } as AxiosResponse;
      });
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });

      await choose("Unassigned");

      expect(patch).toHaveBeenCalledWith("/tickets/7", { assignedToId: null });
      await waitFor(() => expect(assigneeSelect()).toHaveTextContent("Unassigned"));
    });

    it("shows an error and keeps the assignee when saving fails", async () => {
      mockGet({ ...ticket, assignedTo: ben });
      vi.spyOn(api, "patch").mockRejectedValue(httpError(500));
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });

      await choose("Asha Agent");

      expect(
        await screen.findByText("Could not assign the ticket. Please try again."),
      ).toBeInTheDocument();
      expect(assigneeSelect()).toHaveTextContent("Ben Agent");
    });

    it("shows an error when the agents cannot be loaded", async () => {
      mockGet(ticket, httpError(500));
      renderDetailPage();

      expect(
        await screen.findByText("Could not load the agents. Please try again."),
      ).toBeInTheDocument();
    });
  });

  it("says the ticket was not found on a 404", async () => {
    mockGet(httpError(404));
    renderDetailPage("/tickets/999");

    expect(await screen.findByText("Ticket not found.")).toBeInTheDocument();
  });

  it("shows an error when the ticket cannot be loaded", async () => {
    mockGet(httpError(500));
    renderDetailPage();

    expect(
      await screen.findByText("Could not load the ticket. Please try again."),
    ).toBeInTheDocument();
  });
});
