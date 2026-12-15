import { screen } from "@testing-library/react";
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { TicketCategory, type TicketDetail, TicketStatus } from "../lib/tickets";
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
};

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

describe("TicketDetailPage", () => {
  it("requests the ticket from GET /api/tickets/:id", async () => {
    const get = vi
      .spyOn(api, "get")
      .mockResolvedValue({ data: { ticket } } as AxiosResponse<{ ticket: TicketDetail }>);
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
    vi.spyOn(api, "get").mockResolvedValue({ data: { ticket } } as AxiosResponse);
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
    // No assignment yet: every ticket is unassigned.
    expect(screen.getByText("Assigned to")).toBeInTheDocument();
    expect(screen.getByText("Unassigned")).toBeInTheDocument();
    // The body is shown as text, line breaks and all; HTML-looking text is not rendered.
    expect(screen.getByText(/I would like a refund\./)).toHaveTextContent(
      "Hello, I would like a refund. <b>not html</b>",
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows Uncategorized for a ticket without a category", async () => {
    vi.spyOn(api, "get").mockResolvedValue({
      data: { ticket: { ...ticket, category: null, studentName: null } },
    } as AxiosResponse);
    renderDetailPage();

    expect(await screen.findByText("Uncategorized")).toBeInTheDocument();
    expect(screen.getByText("riya@example.com")).toBeInTheDocument();
  });

  it("says the ticket was not found on a 404", async () => {
    vi.spyOn(api, "get").mockRejectedValue(httpError(404));
    renderDetailPage("/tickets/999");

    expect(await screen.findByText("Ticket not found.")).toBeInTheDocument();
  });

  it("shows an error when the ticket cannot be loaded", async () => {
    vi.spyOn(api, "get").mockRejectedValue(httpError(500));
    renderDetailPage();

    expect(
      await screen.findByText("Could not load the ticket. Please try again."),
    ).toBeInTheDocument();
  });
});
