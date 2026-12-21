import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { Link, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Role } from "../lib/role";
import {
  type Assignee,
  TicketCategory,
  type TicketDetail,
  type TicketReply,
  TicketStatus,
} from "../lib/tickets";
import { renderWithQueryClient } from "../test/render";
import { TicketDetailPage } from "./TicketDetailPage";

// Who is logged in.
const session = vi.hoisted(() => ({ role: "agent" }));
vi.mock("../lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: { user: { role: session.role } }, isPending: false }) },
}));

beforeEach(() => {
  session.role = Role.Agent;
});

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
  replies: [],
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

function httpError(status: number, data: object = {}) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError("Request failed", String(status), config, null, {
    status,
    statusText: "",
    headers: {},
    config,
    data,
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

// The select labelled `label` ("Status", "Category" or "Assigned to").
function selectFor(label: string) {
  return screen.getByRole("combobox", { name: label });
}

// Opens the select labelled `label` and picks `option`. Base UI only accepts a mouse click on
// an option that the pointer pressed first.
async function choose(label: string, option: string) {
  await waitFor(() => expect(selectFor(label)).not.toHaveAttribute("data-disabled"));
  fireEvent.click(selectFor(label));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
}

// PATCH /tickets/:id succeeds with `ticket` + the sent changes, and later GETs return it too.
function mockSave(start: TicketDetail, toTicket: (body: Record<string, unknown>) => TicketDetail) {
  let current = start;
  mockGet(() => current);
  return vi.spyOn(api, "patch").mockImplementation(async (_url, body) => {
    current = toTicket(body as Record<string, unknown>);
    return { data: { ticket: current } } as AxiosResponse;
  });
}

describe("TicketDetailPage", () => {
  it("offers Delete ticket to admins only", async () => {
    mockGet(ticket);
    const { unmount } = renderDetailPage();
    await screen.findByRole("heading", { level: 1, name: ticket.subject });
    expect(screen.queryByRole("button", { name: "Delete ticket" })).not.toBeInTheDocument();
    unmount();

    session.role = Role.Admin;
    renderDetailPage();
    expect(await screen.findByRole("button", { name: "Delete ticket" })).toBeInTheDocument();
  });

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

  it("puts every dropdown in the Properties column, and the email in the other", async () => {
    mockGet(ticket);
    renderDetailPage();
    await screen.findByRole("heading", { level: 1, name: ticket.subject });

    const properties = screen.getByRole("region", { name: "Properties" });
    expect(
      within(properties)
        .getAllByRole("combobox")
        .map((select) => select.getAttribute("aria-labelledby")),
    ).toEqual(["ticket-status", "ticket-category", "ticket-assignee"]);
    expect(screen.getAllByRole("combobox")).toHaveLength(3);
    expect(within(properties).queryByText(/I would like a refund/)).not.toBeInTheDocument();
    expect(within(properties).queryByText("Riya Shah")).not.toBeInTheDocument();
  });

  it("shows only the email for a sender without a name", async () => {
    mockGet({ ...ticket, studentName: null });
    renderDetailPage();

    expect(await screen.findByText("riya@example.com")).toBeInTheDocument();
  });

  describe("status", () => {
    it("shows the status and offers Open, Resolved and Closed", async () => {
      mockGet(ticket);
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });
      expect(selectFor("Status")).toHaveTextContent("Open");

      fireEvent.click(selectFor("Status"));

      const options = await screen.findAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual(["Open", "Resolved", "Closed"]);
    });

    it("shows a ticket auto-resolve is working on as Processing, which can't be picked", async () => {
      mockGet({ ...ticket, status: TicketStatus.Processing });
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });
      expect(selectFor("Status")).toHaveTextContent("Processing");

      fireEvent.click(selectFor("Status"));

      const options = await screen.findAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual([
        "Processing",
        "Open",
        "Resolved",
        "Closed",
      ]);
      expect(options[0]).toHaveAttribute("aria-disabled", "true");
    });

    it("changes the status with PATCH /api/tickets/:id", async () => {
      const patch = mockSave(ticket, (body) => ({ ...ticket, ...body }) as TicketDetail);
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });

      await choose("Status", "Resolved");

      expect(patch).toHaveBeenCalledWith("/tickets/7", { status: "Resolved" });
      await waitFor(() => expect(selectFor("Status")).toHaveTextContent("Resolved"));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("does not save when the current status is picked again", async () => {
      mockGet(ticket);
      const patch = vi.spyOn(api, "patch");
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });

      await choose("Status", "Open");

      expect(patch).not.toHaveBeenCalled();
    });

    it("shows an error and keeps the saved status when saving fails", async () => {
      mockGet(ticket);
      vi.spyOn(api, "patch").mockRejectedValue(httpError(500));
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });

      await choose("Status", "Closed");

      expect(
        await screen.findByText("Could not change the status. Please try again."),
      ).toBeInTheDocument();
      expect(selectFor("Status")).toHaveTextContent("Open");
    });
  });

  describe("category", () => {
    it("shows None until a category is set, and offers None and the three categories", async () => {
      mockGet({ ...ticket, category: null });
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });
      expect(selectFor("Category")).toHaveTextContent("None");

      fireEvent.click(selectFor("Category"));

      const options = await screen.findAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual([
        "None",
        "General question",
        "Technical question",
        "Refund request",
      ]);
    });

    it("changes the category with PATCH /api/tickets/:id", async () => {
      const patch = mockSave(ticket, (body) => ({ ...ticket, ...body }) as TicketDetail);
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });
      expect(selectFor("Category")).toHaveTextContent("Refund request");

      await choose("Category", "Technical question");

      expect(patch).toHaveBeenCalledWith("/tickets/7", { category: "TechnicalQuestion" });
      await waitFor(() => expect(selectFor("Category")).toHaveTextContent("Technical question"));
    });

    it("sets the category back to None with null", async () => {
      const patch = mockSave(ticket, (body) => ({ ...ticket, ...body }) as TicketDetail);
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });

      await choose("Category", "None");

      expect(patch).toHaveBeenCalledWith("/tickets/7", { category: null });
      await waitFor(() => expect(selectFor("Category")).toHaveTextContent("None"));
    });

    it("shows an error and keeps the saved category when saving fails", async () => {
      mockGet(ticket);
      vi.spyOn(api, "patch").mockRejectedValue(httpError(500));
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });

      await choose("Category", "General question");

      expect(
        await screen.findByText("Could not change the category. Please try again."),
      ).toBeInTheDocument();
      expect(selectFor("Category")).toHaveTextContent("Refund request");
      // Only that field shows the error.
      expect(screen.queryByText(/Could not change the status/)).not.toBeInTheDocument();
    });
  });

  describe("assigned to", () => {
    const assigneeSelect = () => selectFor("Assigned to");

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

      await choose("Assigned to", "Asha Agent");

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

      await choose("Assigned to", "Unassigned");

      expect(patch).toHaveBeenCalledWith("/tickets/7", { assignedToId: null });
      await waitFor(() => expect(assigneeSelect()).toHaveTextContent("Unassigned"));
    });

    it("shows an error and keeps the assignee when saving fails", async () => {
      mockGet({ ...ticket, assignedTo: ben });
      vi.spyOn(api, "patch").mockRejectedValue(httpError(500));
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });

      await choose("Assigned to", "Asha Agent");

      expect(
        await screen.findByText("Could not assign the ticket. Please try again."),
      ).toBeInTheDocument();
      expect(assigneeSelect()).toHaveTextContent("Ben Agent");
    });

    const HINT = "Reopen to reassign.";

    it.each([TicketStatus.Resolved, TicketStatus.Closed])(
      "is disabled for agents with a hint on a %s ticket, and still names the assignee",
      async (status) => {
        mockGet({ ...ticket, status, assignedTo: ben });
        renderDetailPage();

        expect(await screen.findByText(HINT)).toBeInTheDocument();
        // Also once the agents are loaded, which is what else disables it.
        await waitFor(() => expect(api.get).toHaveBeenCalledWith("/tickets/assignees", expect.anything()));
        expect(assigneeSelect()).toHaveAttribute("data-disabled");
        expect(assigneeSelect()).toHaveTextContent("Ben Agent");
        expect(assigneeSelect()).toHaveAccessibleDescription(HINT);
      },
    );

    it("lets an admin assign a Closed ticket to someone, which reopens it, but not unassign it", async () => {
      session.role = Role.Admin;
      const patch = mockSave(
        { ...ticket, status: TicketStatus.Closed, assignedTo: ben },
        () => ({ ...ticket, status: TicketStatus.Open, assignedTo: asha }),
      );
      renderDetailPage();
      const hint = await screen.findByText("Assigning it to someone else reopens the ticket.");
      await waitFor(() => expect(assigneeSelect()).not.toHaveAttribute("data-disabled"));

      fireEvent.click(assigneeSelect());
      expect(await screen.findByRole("option", { name: "Unassigned" })).toHaveAttribute(
        "data-disabled",
      );
      const option = screen.getByRole("option", { name: "Asha Agent" });
      fireEvent.pointerDown(option, { pointerType: "mouse" });
      fireEvent.click(option);

      await waitFor(() => expect(selectFor("Status")).toHaveTextContent("Open"));
      expect(patch).toHaveBeenCalledWith("/tickets/7", { assignedToId: "user-asha" });
      expect(assigneeSelect()).toHaveTextContent("Asha Agent");
      expect(hint).not.toBeInTheDocument();
    });

    it("is enabled without the hint on an Open ticket", async () => {
      mockGet({ ...ticket, assignedTo: ben });
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });

      await waitFor(() => expect(assigneeSelect()).not.toHaveAttribute("data-disabled"));
      expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    });

    it("when someone closed the ticket meanwhile: shows the server's message and locks, until it is reopened", async () => {
      const refusal = "A resolved or closed ticket can't be reassigned. Reopen it first.";
      let current: TicketDetail = { ...ticket, assignedTo: ben };
      mockGet(() => current);
      const patch = vi.spyOn(api, "patch").mockImplementation(async () => {
        current = { ...current, status: TicketStatus.Closed };
        throw httpError(400, { error: "Invalid input", fields: { assignedToId: refusal } });
      });
      renderDetailPage();
      await screen.findByRole("heading", { level: 1, name: ticket.subject });

      await choose("Assigned to", "Asha Agent");

      expect(await screen.findByText(refusal)).toBeInTheDocument();
      expect(selectFor("Status")).toHaveTextContent("Closed");
      expect(assigneeSelect()).toHaveAttribute("data-disabled");
      expect(assigneeSelect()).toHaveTextContent("Ben Agent");

      patch.mockImplementation(async () => {
        current = { ...current, status: TicketStatus.Open };
        return { data: { ticket: current } } as AxiosResponse;
      });
      await choose("Status", "Open");

      await waitFor(() => expect(assigneeSelect()).not.toHaveAttribute("data-disabled"));
      expect(screen.queryByText(refusal)).not.toBeInTheDocument();
    });

    it("shows an error when the agents cannot be loaded", async () => {
      mockGet(ticket, httpError(500));
      renderDetailPage();

      expect(
        await screen.findByText("Could not load the agents. Please try again."),
      ).toBeInTheDocument();
    });
  });

  // The thread and form themselves are tested in components/TicketReplies.test.tsx.
  describe("replies", () => {
    const replyFrom = (author: Assignee | null, id: number, body: string): TicketReply => ({
      id,
      body,
      author: author && { ...author, image: null },
      fromStudent: false,
      fromAi: false,
      createdAt: `2026-12-15T1${id}:00:00.000Z`,
    });

    it("shows the thread and the reply form below the email, outside Properties", async () => {
      mockGet({ ...ticket, replies: [replyFrom(asha, 1, "First answer")] });
      renderDetailPage();

      const thread = await screen.findByRole("region", { name: "Replies (1)" });
      expect(within(thread).getByText("First answer")).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "Your reply" })).toBeInTheDocument();
      const properties = screen.getByRole("region", { name: "Properties" });
      expect(within(properties).queryByText("First answer")).not.toBeInTheDocument();
      expect(within(properties).queryByRole("textbox")).not.toBeInTheDocument();
      // The email comes before the thread.
      const email = screen.getByText(/I would like a refund\./);
      expect(email.compareDocumentPosition(thread) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("a sent reply appears in the thread; the status and last updated time refresh", async () => {
      let current = ticket;
      mockGet(() => current);
      const post = vi.spyOn(api, "post").mockImplementation(async () => {
        current = {
          ...current,
          updatedAt: "2026-12-15T12:00:00.000Z",
          replies: [replyFrom(asha, 1, "We have refunded you.")],
        };
        return { data: { ticket: current } } as AxiosResponse;
      });
      renderDetailPage();
      await screen.findByRole("region", { name: "Replies (0)" });

      fireEvent.change(screen.getByRole("textbox", { name: "Your reply" }), {
        target: { value: "We have refunded you." },
      });
      fireEvent.click(screen.getByRole("button", { name: "Send reply" }));

      const thread = await screen.findByRole("region", { name: "Replies (1)" });
      expect(within(thread).getByText("We have refunded you.")).toBeInTheDocument();
      expect(within(thread).getByText("Asha Agent")).toBeInTheDocument();
      expect(post).toHaveBeenCalledWith("/tickets/7/replies", { body: "We have refunded you." });
      expect(
        screen.getByText(new Date("2026-12-15T12:00:00.000Z").toLocaleString()),
      ).toBeInTheDocument();
      // Replying does not change the status, and there is no "Send and resolve".
      expect(selectFor("Status")).toHaveTextContent("Open");
      expect(screen.queryByRole("button", { name: "Send and resolve" })).toBeNull();
    });
  });

  it("starts with an empty reply box on another ticket, also one that is already loaded", async () => {
    const other = { ...ticket, id: 8, subject: "Cannot log in" };
    vi.spyOn(api, "get").mockImplementation(async (url: string) => {
      if (url === "/tickets/assignees") return { data: { assignees: [] } } as AxiosResponse;
      return { data: { ticket: url === "/tickets/8" ? other : ticket } } as AxiosResponse;
    });
    renderWithQueryClient(
      <>
        <Link to="/tickets/7">Go to 7</Link>
        <Link to="/tickets/8">Go to 8</Link>
        <Routes>
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Routes>
      </>,
      { route: "/tickets/8" },
    );
    await screen.findByRole("heading", { level: 1, name: other.subject });
    fireEvent.click(screen.getByRole("link", { name: "Go to 7" }));
    await screen.findByRole("heading", { level: 1, name: ticket.subject });
    fireEvent.change(screen.getByLabelText("Your reply"), { target: { value: "Only for 7" } });

    fireEvent.click(screen.getByRole("link", { name: "Go to 8" }));

    await screen.findByRole("heading", { level: 1, name: other.subject });
    expect(screen.getByLabelText("Your reply")).toHaveValue("");
  });

  it("shows when the ticket was received", async () => {
    mockGet(ticket);
    renderDetailPage();
    await screen.findByRole("heading", { level: 1, name: ticket.subject });

    expect(screen.getByText("Received")).toBeInTheDocument();
    expect(screen.getByText(new Date(ticket.createdAt).toLocaleString())).toBeInTheDocument();
  });

  it("says so when the email has no text", async () => {
    mockGet({ ...ticket, body: "" });
    renderDetailPage();

    expect(await screen.findByText("This email has no text.")).toBeInTheDocument();
  });

  it("Back to tickets returns to the list with the filters it came from", async () => {
    mockGet(ticket);
    renderWithQueryClient(
      <Routes>
        <Route path="/tickets/:id" element={<TicketDetailPage />} />
      </Routes>,
      { route: { pathname: "/tickets/7", state: { from: "/tickets?status=Open&page=2" } } },
    );
    await screen.findByRole("heading", { level: 1, name: ticket.subject });

    expect(screen.getByRole("link", { name: "Back to tickets" })).toHaveAttribute(
      "href",
      "/tickets?status=Open&page=2",
    );
  });

  it("Back to tickets returns to My tickets when opened from there", async () => {
    mockGet(ticket);
    renderWithQueryClient(
      <Routes>
        <Route path="/tickets/:id" element={<TicketDetailPage />} />
      </Routes>,
      { route: { pathname: "/tickets/7", state: { from: "/my-tickets?page=2" } } },
    );
    await screen.findByRole("heading", { level: 1, name: ticket.subject });

    expect(screen.getByRole("link", { name: "Back to tickets" })).toHaveAttribute(
      "href",
      "/my-tickets?page=2",
    );
  });

  it("Back to tickets ignores a path that is not a ticket list", async () => {
    mockGet(ticket);
    renderWithQueryClient(
      <Routes>
        <Route path="/tickets/:id" element={<TicketDetailPage />} />
      </Routes>,
      { route: { pathname: "/tickets/7", state: { from: "//example.com/tickets" } } },
    );
    await screen.findByRole("heading", { level: 1, name: ticket.subject });

    expect(screen.getByRole("link", { name: "Back to tickets" })).toHaveAttribute(
      "href",
      "/tickets",
    );
  });

  it("Back to tickets ignores state that is not a search string", async () => {
    mockGet(ticket);
    renderWithQueryClient(
      <Routes>
        <Route path="/tickets/:id" element={<TicketDetailPage />} />
      </Routes>,
      { route: { pathname: "/tickets/7", state: { from: 5 } } },
    );
    await screen.findByRole("heading", { level: 1, name: ticket.subject });

    expect(screen.getByRole("link", { name: "Back to tickets" })).toHaveAttribute(
      "href",
      "/tickets",
    );
  });

  it("asks for the ticket id from the URL, encoded", async () => {
    const get = mockGet(httpError(404));
    renderDetailPage("/tickets/abc%20def");

    expect(await screen.findByText("Ticket not found.")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/tickets/abc%20def", { signal: expect.any(AbortSignal) });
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
