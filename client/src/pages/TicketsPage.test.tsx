import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { AxiosResponse } from "axios";
import { Route, Routes, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { type Ticket, TicketCategory, type TicketPage, TicketStatus } from "../lib/tickets";
import { renderWithQueryClient } from "../test/render";
import { TicketsPage } from "./TicketsPage";

const newest: Ticket = {
  id: 3,
  subject: "Refund for my course",
  studentEmail: "riya@example.com",
  studentName: "Riya Shah",
  status: TicketStatus.Open,
  category: TicketCategory.RefundRequest,
  createdAt: "2026-12-14T11:30:00.000Z",
};
const middle: Ticket = {
  id: 2,
  subject: "Video does not play",
  studentEmail: "sam@example.com",
  studentName: null,
  status: TicketStatus.Resolved,
  category: TicketCategory.TechnicalQuestion,
  createdAt: "2026-12-14T10:00:00.000Z",
};
const oldest: Ticket = {
  id: 1,
  subject: "Where is my certificate?",
  studentEmail: "lee@example.com",
  studentName: "Lee Park",
  status: TicketStatus.Closed,
  category: null,
  createdAt: "2026-12-13T09:15:00.000Z",
};

// Makes GET /api/tickets answer with `tickets`, out of `total` matching tickets.
function mockTickets(tickets: Ticket[], total = tickets.length) {
  return vi
    .spyOn(api, "get")
    .mockResolvedValue({ data: { tickets, total } } as AxiosResponse<TicketPage>);
}

// Renders the page at `route` (the sort is read from the URL).
function renderTicketsPage(route = "/tickets") {
  return renderWithQueryClient(<TicketsPage />, { route });
}

const DEFAULT_PAGE = { page: 1, pageSize: 20 };
const DEFAULT_PARAMS = { sortBy: "createdAt", sortOrder: "desc", ...DEFAULT_PAGE };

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

    const headers = within(table).getAllByRole("columnheader").map((th) => th.textContent);
    expect(headers).toEqual(["#", "Subject", "Sender", "Category", "Status", "Received"]);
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

  it("links each subject to the ticket's page", async () => {
    mockTickets([newest]);
    renderTicketsPage();

    expect(await screen.findByRole("link", { name: newest.subject })).toHaveAttribute(
      "href",
      `/tickets/${newest.id}`,
    );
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

  it("shows each category, or Uncategorized when there is none", async () => {
    mockTickets([newest, middle, oldest]);
    renderTicketsPage();
    await screen.findByText(newest.subject);

    expect(rowWith(newest.subject).getByText("Refund request")).toBeInTheDocument();
    expect(rowWith(middle.subject).getByText("Technical question")).toBeInTheDocument();
    expect(rowWith(oldest.subject).getByText("Uncategorized")).toBeInTheDocument();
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
          params: { sortBy: "subject", sortOrder: "asc", ...DEFAULT_PAGE },
          signal: expect.any(AbortSignal),
        }),
      );
      expect(header("Subject")).toHaveAttribute("aria-sort", "ascending");
      expect(header("Received")).toHaveAttribute("aria-sort", "none");

      fireEvent.click(within(header("Subject")).getByRole("button"));
      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith("/tickets", {
          params: { sortBy: "subject", sortOrder: "desc", ...DEFAULT_PAGE },
          signal: expect.any(AbortSignal),
        }),
      );
      expect(header("Subject")).toHaveAttribute("aria-sort", "descending");
    });

    it("sorts Sender by email, Category A to Z and # newest first", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage();
      await screen.findByText(newest.subject);

      fireEvent.click(within(header("Sender")).getByRole("button"));
      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith("/tickets", {
          params: { sortBy: "studentEmail", sortOrder: "asc", ...DEFAULT_PAGE },
          signal: expect.any(AbortSignal),
        }),
      );

      fireEvent.click(within(header("Category")).getByRole("button"));
      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith("/tickets", {
          params: { sortBy: "category", sortOrder: "asc", ...DEFAULT_PAGE },
          signal: expect.any(AbortSignal),
        }),
      );

      fireEvent.click(within(header("#")).getByRole("button"));
      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith("/tickets", {
          params: { sortBy: "id", sortOrder: "desc", ...DEFAULT_PAGE },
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
        params: { sortBy: "status", sortOrder: "asc", ...DEFAULT_PAGE },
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

  describe("filters", () => {
    function subjectFilter() {
      return screen.getByRole("searchbox", { name: "Filter by subject" });
    }
    function senderFilter() {
      return screen.getByRole("searchbox", { name: "Filter by sender" });
    }
    function statusFilter() {
      return screen.getByRole("combobox", { name: "Filter by status" });
    }
    function categoryFilter() {
      return screen.getByRole("combobox", { name: "Filter by category" });
    }
    // Opens a select filter and picks `option`. Base UI only accepts a mouse click on an
    // option that the pointer pressed first.
    async function choose(select: HTMLElement, option: string) {
      fireEvent.click(select);
      const item = await screen.findByRole("option", { name: option });
      fireEvent.pointerDown(item, { pointerType: "mouse" });
      fireEvent.click(item);
    }
    function calledWith(params: object) {
      return ["/tickets", { params: { ...DEFAULT_PARAMS, ...params }, signal: expect.any(AbortSignal) }];
    }

    it("starts with no filters", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage();
      await screen.findByText(newest.subject);

      expect(subjectFilter()).toHaveValue("");
      expect(senderFilter()).toHaveValue("");
      expect(statusFilter()).toHaveTextContent("All statuses");
      expect(categoryFilter()).toHaveTextContent("All categories");
      expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
      expect(get).toHaveBeenCalledWith(...calledWith({}));
    });

    it("asks the server for tickets whose subject contains the typed text, once typing pauses", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage();
      await screen.findByText(newest.subject);

      fireEvent.change(subjectFilter(), { target: { value: "ref" } });
      fireEvent.change(subjectFilter(), { target: { value: "refund " } });

      await waitFor(() => expect(get).toHaveBeenLastCalledWith(...calledWith({ subject: "refund" })));
      // One request for the page, one for the finished search; none for "ref".
      expect(get).toHaveBeenCalledTimes(2);
    });

    it("asks the server for tickets from a sender, keeping the sort", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage("/tickets?sortBy=subject&sortOrder=asc");
      await screen.findByText(newest.subject);

      fireEvent.change(senderFilter(), { target: { value: "riya" } });

      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith("/tickets", {
          params: { sender: "riya", sortBy: "subject", sortOrder: "asc", ...DEFAULT_PAGE },
          signal: expect.any(AbortSignal),
        }),
      );
    });

    it("asks the server for one status", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage();
      await screen.findByText(newest.subject);

      await choose(statusFilter(), "Resolved");

      await waitFor(() => expect(get).toHaveBeenLastCalledWith(...calledWith({ status: "Resolved" })));
      expect(statusFilter()).toHaveTextContent("Resolved");
    });

    it("offers only the statuses agents see, not New or Processing", async () => {
      mockTickets([newest]);
      renderTicketsPage();
      await screen.findByText(newest.subject);

      fireEvent.click(statusFilter());

      const options = await screen.findAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual([
        "All statuses",
        "Open",
        "Resolved",
        "Closed",
      ]);
    });

    it("asks the server for one category", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage();
      await screen.findByText(newest.subject);

      await choose(categoryFilter(), "Refund request");
      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith(...calledWith({ category: "RefundRequest" })),
      );
      expect(categoryFilter()).toHaveTextContent("Refund request");

      await choose(categoryFilter(), "All categories");
      await waitFor(() => expect(get).toHaveBeenLastCalledWith(...calledWith({})));
    });

    it("combines the filters from the URL and fills in the inputs", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage(
        "/tickets?subject=refund&sender=riya&category=TechnicalQuestion&status=Open",
      );
      await screen.findByText(newest.subject);

      expect(get).toHaveBeenCalledWith(
        ...calledWith({
          subject: "refund",
          sender: "riya",
          category: "TechnicalQuestion",
          status: "Open",
        }),
      );
      expect(categoryFilter()).toHaveTextContent("Technical question");
      expect(subjectFilter()).toHaveValue("refund");
      expect(senderFilter()).toHaveValue("riya");
      expect(statusFilter()).toHaveTextContent("Open");
    });

    it("clears every filter at once", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage("/tickets?subject=refund&sender=riya&category=RefundRequest&status=Open");
      await screen.findByText(newest.subject);

      fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

      await waitFor(() => expect(get).toHaveBeenLastCalledWith(...calledWith({})));
      expect(subjectFilter()).toHaveValue("");
      expect(senderFilter()).toHaveValue("");
      expect(statusFilter()).toHaveTextContent("All statuses");
      expect(categoryFilter()).toHaveTextContent("All categories");
      expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
    });

    it("asks for the tickets resolved automatically, and keeps that filter with the others", async () => {
      const get = mockTickets([middle]);
      renderTicketsPage("/tickets?resolvedBy=ai");
      await screen.findByText(middle.subject);

      expect(get).toHaveBeenCalledWith(...calledWith({ resolvedBy: "ai" }));
      expect(screen.getByRole("button", { name: "Clear filters" })).toBeInTheDocument();

      await choose(statusFilter(), "Closed");
      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith(...calledWith({ resolvedBy: "ai", status: "Closed" })),
      );
    });

    it("removes the resolved automatically filter on its own", async () => {
      const get = mockTickets([middle]);
      renderTicketsPage("/tickets?resolvedBy=ai&status=Resolved");
      await screen.findByText(middle.subject);

      fireEvent.click(
        screen.getByRole("button", { name: "Remove filter: Resolved automatically" }),
      );

      await waitFor(() =>
        expect(get).toHaveBeenLastCalledWith(...calledWith({ status: "Resolved" })),
      );
      expect(
        screen.queryByRole("button", { name: "Remove filter: Resolved automatically" }),
      ).not.toBeInTheDocument();
    });

    it("clears the resolved automatically filter with the others", async () => {
      const get = mockTickets([middle]);
      renderTicketsPage("/tickets?resolvedBy=ai&subject=video");
      await screen.findByText(middle.subject);

      fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

      await waitFor(() => expect(get).toHaveBeenLastCalledWith(...calledWith({})));
      expect(subjectFilter()).toHaveValue("");
    });

    describe("assignee", () => {
      // Lists `newest`, and answers the request for the names with Asha.
      function mockWithAssignees() {
        return vi.spyOn(api, "get").mockImplementation(
          async (url) =>
            ({
              data:
                url === "/tickets/assignees"
                  ? { assignees: [{ id: "u-asha", name: "Asha Verma" }] }
                  : { tickets: [newest], total: 1 },
            }) as AxiosResponse,
        );
      }

      it("shows whose tickets are listed, and removes only that filter, back to page 1", async () => {
        const get = mockWithAssignees();
        renderTicketsPage("/tickets?assignee=u-asha&status=Open&page=2");

        const button = await screen.findByRole("button", {
          name: "Remove filter: Assigned to: Asha Verma",
        });
        expect(button).toHaveTextContent("Assigned to: Asha Verma");
        expect(get).toHaveBeenCalledWith(
          ...calledWith({ assignee: "u-asha", status: "Open", page: 2 }),
        );

        fireEvent.click(button);
        await waitFor(() =>
          expect(get).toHaveBeenLastCalledWith(...calledWith({ status: "Open" })),
        );
        expect(screen.queryByRole("button", { name: /Assigned to/ })).not.toBeInTheDocument();
      });

      it("shows Unassigned for none, without asking for the names", async () => {
        const get = mockWithAssignees();
        renderTicketsPage("/tickets?assignee=none");
        await screen.findByText(newest.subject);

        expect(
          screen.getByRole("button", { name: "Remove filter: Unassigned" }),
        ).toBeInTheDocument();
        expect(get).toHaveBeenCalledTimes(1);
        expect(get).toHaveBeenCalledWith(...calledWith({ assignee: "none" }));
      });

      it("says Unknown agent for an id that is not in the team", async () => {
        mockWithAssignees();
        renderTicketsPage("/tickets?assignee=u-gone");

        expect(
          await screen.findByRole("button", { name: "Remove filter: Assigned to: Unknown agent" }),
        ).toBeInTheDocument();
      });

      it("is removed by Clear filters", async () => {
        const get = mockWithAssignees();
        renderTicketsPage("/tickets?assignee=none&subject=video");
        await screen.findByText(newest.subject);

        fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
        await waitFor(() => expect(get).toHaveBeenLastCalledWith(...calledWith({})));
      });

      it.each([
        ["/tickets?assignee=u-asha", "No tickets assigned to Asha Verma."],
        ["/tickets?assignee=u-asha&status=Open", "No open tickets assigned to Asha Verma."],
        ["/tickets?assignee=u-gone", "No tickets assigned to this agent."],
        ["/tickets?assignee=none&status=Open", "No unassigned open tickets."],
        ["/tickets?assignee=u-asha&subject=video", "No tickets match these filters."],
        ["/my-tickets?status=Open", "No open tickets assigned to you."],
      ])("says why the list is empty: %s", async (route, message) => {
        vi.spyOn(api, "get").mockImplementation(
          async (url) =>
            ({
              data:
                url === "/tickets/assignees"
                  ? { assignees: [{ id: "u-asha", name: "Asha Verma" }] }
                  : { tickets: [], total: 0 },
            }) as AxiosResponse,
        );
        renderWithQueryClient(<TicketsPage assignedToMe={route.startsWith("/my-tickets")} />, {
          route,
        });

        expect(await screen.findByText(message)).toBeInTheDocument();
      });

      // An empty list for Asha; `names` answers the request for the names.
      function mockEmptyList(names: () => Promise<unknown>) {
        return vi.spyOn(api, "get").mockImplementation(
          async (url) =>
            ({
              data: url === "/tickets/assignees" ? await names() : { tickets: [], total: 0 },
            }) as AxiosResponse,
        );
      }

      it("shows loading rows, not an empty message, while the next list loads", async () => {
        const get = mockEmptyList(async () => ({ assignees: [] }));
        renderTicketsPage("/tickets?assignee=none");
        await screen.findByText("No unassigned tickets.");

        get.mockReturnValue(new Promise(() => {}));
        fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

        expect(await screen.findByRole("table")).toHaveAttribute("aria-busy", "true");
        expect(screen.queryByText(/^No .*tickets/)).not.toBeInTheDocument();
      });

      it("waits for the name before saying whose list is empty", async () => {
        let answer = (_: unknown) => {};
        mockEmptyList(() => new Promise((resolve) => (answer = resolve)));
        renderTicketsPage("/tickets?assignee=u-asha");

        await screen.findByRole("status", { name: "Loading the agent's name" });
        expect(screen.queryByText(/this agent/)).not.toBeInTheDocument();

        answer({ assignees: [{ id: "u-asha", name: "Asha Verma" }] });
        expect(await screen.findByText("No tickets assigned to Asha Verma.")).toBeInTheDocument();
      });

      it("does not call someone unknown when the names can't be loaded", async () => {
        mockEmptyList(() => Promise.reject(new Error("Network Error")));
        renderTicketsPage("/tickets?assignee=u-asha");

        expect(
          await screen.findByRole("button", {
            name: "Remove filter: Assigned to: name unavailable",
          }),
        ).toBeInTheDocument();
        expect(
          await screen.findByText("No tickets assigned to this agent."),
        ).toBeInTheDocument();
      });

      it("cuts a long name off, with the full name as its title", async () => {
        const name = "Maximiliana ".repeat(8).trim();
        mockEmptyList(async () => ({ assignees: [{ id: "u-asha", name }] }));
        renderTicketsPage("/tickets?assignee=u-asha");

        const button = await screen.findByRole("button", { name: /Maximiliana/ });
        expect(button).toHaveAttribute("title", `Assigned to: ${name}`);
        expect(button).toHaveClass("max-w-full");
        expect(within(button).getByText(`Assigned to: ${name}`)).toHaveClass("truncate");
      });

      it("is ignored on My tickets", async () => {
        const get = mockWithAssignees();
        renderWithQueryClient(<TicketsPage title="My tickets" assignedToMe />, {
          route: "/my-tickets?assignee=u-asha",
        });
        await screen.findByText(newest.subject);

        expect(get).toHaveBeenCalledWith(...calledWith({ assignedTo: "me" }));
        expect(screen.queryByRole("button", { name: /Assigned to/ })).not.toBeInTheDocument();
      });
    });

    it("ignores invalid filters in the URL", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage(`/tickets?status=Deleted&category=none&subject=${"x".repeat(201)}&sender=%20%20&resolvedBy=agent`);
      await screen.findByText(newest.subject);

      expect(get).toHaveBeenCalledWith(...calledWith({}));
    });

    it("says when no tickets match, and keeps the filters", async () => {
      mockTickets([]);
      renderTicketsPage("/tickets?subject=nothing");

      expect(await screen.findByText("No tickets match these filters.")).toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      expect(subjectFilter()).toHaveValue("nothing");
    });
  });

  describe("pagination", () => {
    function pager() {
      return within(screen.getByRole("navigation", { name: "Pagination" }));
    }
    function lastCalledWith(get: ReturnType<typeof mockTickets>, params: object) {
      return waitFor(() =>
        expect(get).toHaveBeenLastCalledWith("/tickets", {
          params: { ...DEFAULT_PARAMS, ...params },
          signal: expect.any(AbortSignal),
        }),
      );
    }

    it("shows one page with the buttons disabled when everything fits", async () => {
      mockTickets([newest, middle, oldest]);
      renderTicketsPage();
      await screen.findByText(newest.subject);

      expect(pager().getByText("Showing 1–3 of 3")).toBeInTheDocument();
      expect(pager().getByText("Page 1 of 1")).toBeInTheDocument();
      for (const name of ["First page", "Previous page", "Next page", "Last page"]) {
        expect(pager().getByRole("button", { name })).toBeDisabled();
      }
    });

    it("asks the server for the next, last and first page", async () => {
      const get = mockTickets([newest, middle, oldest], 45);
      renderTicketsPage();
      await screen.findByText(newest.subject);
      expect(pager().getByText("Page 1 of 3")).toBeInTheDocument();
      expect(pager().getByRole("button", { name: "Previous page" })).toBeDisabled();

      fireEvent.click(pager().getByRole("button", { name: "Next page" }));
      await lastCalledWith(get, { page: 2 });
      expect(pager().getByText("Page 2 of 3")).toBeInTheDocument();
      expect(pager().getByText("Showing 21–40 of 45")).toBeInTheDocument();

      fireEvent.click(pager().getByRole("button", { name: "Last page" }));
      await lastCalledWith(get, { page: 3 });
      expect(pager().getByText("Showing 41–45 of 45")).toBeInTheDocument();
      expect(pager().getByRole("button", { name: "Next page" })).toBeDisabled();

      fireEvent.click(pager().getByRole("button", { name: "First page" }));
      await lastCalledWith(get, { page: 1 });
    });

    it("uses the page and page size from the URL", async () => {
      const get = mockTickets([newest], 45);
      renderTicketsPage("/tickets?page=2&pageSize=10");
      await screen.findByText(newest.subject);

      expect(get).toHaveBeenCalledWith("/tickets", {
        params: { ...DEFAULT_PARAMS, page: 2, pageSize: 10 },
        signal: expect.any(AbortSignal),
      });
      expect(pager().getByText("Page 2 of 5")).toBeInTheDocument();
      expect(pager().getByText("Showing 11–20 of 45")).toBeInTheDocument();
      expect(pager().getByRole("combobox", { name: "Rows per page" })).toHaveTextContent("10");
    });

    it("changes the rows per page and goes back to page 1", async () => {
      const get = mockTickets([newest], 120);
      renderTicketsPage("/tickets?page=3");
      await screen.findByText(newest.subject);

      fireEvent.click(pager().getByRole("combobox", { name: "Rows per page" }));
      const option = await screen.findByRole("option", { name: "50" });
      fireEvent.pointerDown(option, { pointerType: "mouse" });
      fireEvent.click(option);

      await lastCalledWith(get, { page: 1, pageSize: 50 });
      expect(pager().getByText("Page 1 of 3")).toBeInTheDocument();
    });

    it("goes back to page 1 when the sort or a filter changes", async () => {
      const get = mockTickets([newest], 45);
      renderTicketsPage("/tickets?page=3");
      await screen.findByText(newest.subject);

      fireEvent.click(within(screen.getByRole("columnheader", { name: "Subject" })).getByRole("button"));
      await lastCalledWith(get, { sortBy: "subject", sortOrder: "asc", page: 1 });

      fireEvent.click(pager().getByRole("button", { name: "Next page" }));
      await lastCalledWith(get, { sortBy: "subject", sortOrder: "asc", page: 2 });

      fireEvent.change(screen.getByRole("searchbox", { name: "Filter by subject" }), {
        target: { value: "refund" },
      });
      await lastCalledWith(get, { sortBy: "subject", sortOrder: "asc", subject: "refund", page: 1 });
    });

    it.each([
      { total: 45, lastPage: 3 },
      // E.g. the only ticket on page 2 was resolved.
      { total: 20, lastPage: 1 },
    ])("goes to page $lastPage of $total tickets when past the end, keeping the filters", async ({
      total,
      lastPage,
    }) => {
      const get = vi.spyOn(api, "get").mockImplementation(async (_url, config) => {
        const { page } = config?.params as { page: number };
        const tickets = page > lastPage ? [] : [newest];
        return { data: { tickets, total } } as AxiosResponse<TicketPage>;
      });
      renderTicketsPage("/tickets?status=Open&page=9");

      expect(await screen.findByText(newest.subject)).toBeInTheDocument();
      expect(pager().getByText(`Page ${lastPage} of ${lastPage}`)).toBeInTheDocument();
      await lastCalledWith(get, { status: "Open", page: lastPage });
    });

    it("ignores an invalid page or page size in the URL", async () => {
      const get = mockTickets([newest]);
      renderTicketsPage("/tickets?page=0&pageSize=500");
      await screen.findByText(newest.subject);

      expect(get).toHaveBeenCalledWith("/tickets", {
        params: DEFAULT_PARAMS,
        signal: expect.any(AbortSignal),
      });
    });

    it("has no pagination when there are no tickets", async () => {
      mockTickets([]);
      renderTicketsPage();

      expect(await screen.findByText("No tickets yet.")).toBeInTheDocument();
      expect(screen.queryByRole("navigation", { name: "Pagination" })).not.toBeInTheDocument();
    });
  });

  describe("My tickets", () => {
    // Shows the link state the detail page receives.
    function DetailStub() {
      const { state } = useLocation();
      return <p>from: {String(state?.from)}</p>;
    }

    function renderMyTickets(route = "/my-tickets") {
      return renderWithQueryClient(
        <Routes>
          <Route path="/my-tickets" element={<TicketsPage title="My tickets" assignedToMe />} />
          <Route path="/tickets/:id" element={<DetailStub />} />
        </Routes>,
        { route },
      );
    }

    it("asks only for the tickets assigned to the logged-in user", async () => {
      const get = mockTickets([newest]);
      renderMyTickets();

      expect(screen.getByRole("heading", { level: 1, name: "My tickets" })).toBeInTheDocument();
      await screen.findByRole("table", { name: "My tickets" });
      expect(get).toHaveBeenCalledWith("/tickets", {
        params: { ...DEFAULT_PARAMS, assignedTo: "me" },
        signal: expect.any(AbortSignal),
      });
    });

    it("says when nothing is assigned to the user", async () => {
      mockTickets([]);
      renderMyTickets();

      expect(await screen.findByText("No tickets assigned to you yet.")).toBeInTheDocument();
    });

    it("passes its own path and filters to the ticket page", async () => {
      mockTickets([newest]);
      renderMyTickets("/my-tickets?status=Open");

      fireEvent.click(await screen.findByRole("link", { name: newest.subject }));

      expect(await screen.findByText("from: /my-tickets?status=Open")).toBeInTheDocument();
    });
  });
});
