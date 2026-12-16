// Unit tests for changing a ticket (status, category, assignee): the update schema, the API
// helpers and the query options. The selects are tested in pages/TicketDetailPage.test.tsx.
import { QueryClient } from "@tanstack/react-query";
import type { AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "./api";
import {
  addReply,
  type Assignee,
  assigneesQuery,
  createReplySchema,
  fetchAssignees,
  fetchTicket,
  TicketCategory,
  type TicketDetail,
  ticketQuery,
  TicketStatus,
  updateTicket,
  updateTicketSchema,
} from "./tickets";

const asha: Assignee = { id: "user-asha", name: "Asha Agent" };

const ticket: TicketDetail = {
  id: 7,
  subject: "Refund for my course",
  studentEmail: "riya@example.com",
  studentName: "Riya Shah",
  status: TicketStatus.Open,
  category: TicketCategory.RefundRequest,
  createdAt: "2026-12-14T11:30:00.000Z",
  updatedAt: "2026-12-15T09:45:00.000Z",
  body: "I would like a refund.",
  assignedTo: asha,
  replies: [],
};

// The message for each invalid field, e.g. { assignedToId: "Choose an agent." }.
function errorsFor(values: Record<string, unknown>) {
  const result = updateTicketSchema.safeParse(values);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]));
}

describe("updateTicketSchema", () => {
  it("needs at least one change", () => {
    expect(errorsFor({})).toEqual({ body: "Nothing to change." });
    expect(errorsFor({ assignedToId: undefined })).toEqual({ body: "Nothing to change." });
  });

  it("accepts several changes at once", () => {
    const values = { status: "Resolved", category: "TechnicalQuestion", assignedToId: "user-asha" };
    expect(updateTicketSchema.safeParse(values)).toEqual({ success: true, data: values });
  });

  it("drops unknown fields, so only status, category and assignee can change", () => {
    expect(updateTicketSchema.parse({ status: "Closed", subject: "Changed", body: "x" })).toEqual({
      status: "Closed",
    });
  });

  describe("status", () => {
    it.each([TicketStatus.Open, TicketStatus.Resolved, TicketStatus.Closed])("accepts %s", (status) => {
      expect(updateTicketSchema.parse({ status })).toEqual({ status });
    });

    // New and Processing belong to auto-resolve: agents can't move a ticket back into them.
    it.each(["Deleted", "open", "", null, 1, "New", "Processing"])("rejects %j", (status) => {
      expect(errorsFor({ status })).toEqual({ status: "Unknown status." });
    });
  });

  describe("category", () => {
    it.each(Object.values(TicketCategory))("accepts %s", (category) => {
      expect(updateTicketSchema.parse({ category })).toEqual({ category });
    });

    it("accepts null (None), which clears the category", () => {
      expect(updateTicketSchema.parse({ category: null })).toEqual({ category: null });
    });

    it.each(["Spam", "Refund request", ""])("rejects %j", (category) => {
      expect(errorsFor({ category })).toEqual({ category: "Unknown category." });
    });
  });

  describe("assignedToId", () => {
    it("accepts a user id", () => {
      expect(updateTicketSchema.parse({ assignedToId: "user-asha" })).toEqual({
        assignedToId: "user-asha",
      });
    });

    it("accepts null, which unassigns the ticket", () => {
      expect(updateTicketSchema.parse({ assignedToId: null })).toEqual({ assignedToId: null });
    });

    it("trims spaces around the id", () => {
      expect(updateTicketSchema.parse({ assignedToId: "  user-asha " }).assignedToId).toBe(
        "user-asha",
      );
    });

    it.each([
      ["empty", ""],
      ["only spaces", "   "],
      ["a number", 5],
      ["an object", { id: "user-asha" }],
      ["over 100 characters", "x".repeat(101)],
    ])("rejects an id that is %s", (_case, assignedToId) => {
      expect(errorsFor({ assignedToId })).toEqual({ assignedToId: "Choose an agent." });
    });

    it("accepts an id of exactly 100 characters", () => {
      expect(errorsFor({ assignedToId: "x".repeat(100) })).toEqual({});
    });
  });

  it("reports every invalid field at once", () => {
    expect(errorsFor({ status: "Nope", category: "Nope", assignedToId: "" })).toEqual({
      status: "Unknown status.",
      category: "Unknown category.",
      assignedToId: "Choose an agent.",
    });
  });
});

describe("fetchAssignees", () => {
  it("returns the assignees from GET /tickets/assignees, passing the signal", async () => {
    const get = vi
      .spyOn(api, "get")
      .mockResolvedValue({ data: { assignees: [asha] } } as AxiosResponse);
    const signal = new AbortController().signal;

    await expect(fetchAssignees(signal)).resolves.toEqual([asha]);
    expect(get).toHaveBeenCalledWith("/tickets/assignees", { signal });
  });

  it("rejects when the request fails", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Network Error"));

    await expect(fetchAssignees(new AbortController().signal)).rejects.toThrow("Network Error");
  });
});

describe("assigneesQuery", () => {
  it("lives under the users key, so user changes refresh it", async () => {
    expect(assigneesQuery.queryKey).toEqual(["users", "assignees"]);

    vi.spyOn(api, "get").mockResolvedValue({ data: { assignees: [asha] } } as AxiosResponse);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await queryClient.fetchQuery(assigneesQuery);
    await queryClient.invalidateQueries({ queryKey: ["users"] });

    expect(queryClient.getQueryState(assigneesQuery.queryKey)?.isInvalidated).toBe(true);
  });
});

describe("updateTicket", () => {
  it("sends PATCH /tickets/:id with the changes and returns the updated ticket", async () => {
    const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: { ticket } } as AxiosResponse);

    await expect(updateTicket("7", { status: "Resolved" })).resolves.toEqual(ticket);
    expect(patch).toHaveBeenCalledWith("/tickets/7", { status: "Resolved" });
  });

  it("sends a category, or an assignee of null to unassign", async () => {
    const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: { ticket } } as AxiosResponse);

    await updateTicket("7", { category: "GeneralQuestion" });
    await updateTicket("7", { assignedToId: null });

    expect(patch).toHaveBeenNthCalledWith(1, "/tickets/7", { category: "GeneralQuestion" });
    expect(patch).toHaveBeenNthCalledWith(2, "/tickets/7", { assignedToId: null });
  });

  it("encodes the id, so it can't change the URL path", async () => {
    const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: { ticket } } as AxiosResponse);

    await updateTicket("7/../users", { assignedToId: null });

    expect(patch).toHaveBeenCalledWith("/tickets/7%2F..%2Fusers", { assignedToId: null });
  });

  it("rejects when the server refuses", async () => {
    vi.spyOn(api, "patch").mockRejectedValue(new Error("Request failed with status code 400"));

    await expect(updateTicket("7", { assignedToId: "gone" })).rejects.toThrow("400");
  });
});

describe("fetchTicket / ticketQuery", () => {
  it("returns the ticket with its assignee, passing the signal", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: { ticket } } as AxiosResponse);
    const signal = new AbortController().signal;

    await expect(fetchTicket("7", signal)).resolves.toEqual(ticket);
    expect(get).toHaveBeenCalledWith("/tickets/7", { signal });
  });

  it("lives under the tickets key, so saving a change refreshes it", () => {
    expect(ticketQuery("7").queryKey).toEqual(["tickets", "detail", "7"]);
  });
});

describe("createReplySchema", () => {
  const messageFor = (values: Record<string, unknown>) =>
    createReplySchema.safeParse(values).error?.issues[0]?.message;

  it("trims the reply and drops unknown fields", () => {
    expect(createReplySchema.parse({ body: "  Thanks!  ", resolve: true })).toEqual({
      body: "Thanks!",
    });
  });

  it.each([
    ["missing", {}],
    ["empty", { body: "" }],
    ["only spaces and new lines", { body: "  \n " }],
  ])("asks for a reply when it is %s", (_case, values) => {
    expect(messageFor(values)).toBe("Write a reply.");
  });

  it("accepts 10,000 characters and rejects more", () => {
    expect(messageFor({ body: "x".repeat(10_000) })).toBeUndefined();
    expect(messageFor({ body: "x".repeat(10_001) })).toBe(
      "Reply must be at most 10,000 characters.",
    );
  });

});

describe("addReply", () => {
  it("sends POST /tickets/:id/replies and returns the ticket with its thread", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { ticket } } as AxiosResponse);

    await expect(addReply("7", { body: "Hi" })).resolves.toEqual(ticket);
    expect(post).toHaveBeenCalledWith("/tickets/7/replies", { body: "Hi" });
  });

  it("encodes the id, so it can't change the URL path", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { ticket } } as AxiosResponse);

    await addReply("7/../users", { body: "Hi" });

    expect(post).toHaveBeenCalledWith("/tickets/7%2F..%2Fusers/replies", { body: "Hi" });
  });
});
