// Unit tests for ticket assignment: the assign schema, the API helpers and the query options.
// The Assigned to select itself is tested in pages/TicketDetailPage.test.tsx.
import { QueryClient } from "@tanstack/react-query";
import type { AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "./api";
import {
  type Assignee,
  assigneesQuery,
  assignTicket,
  assignTicketSchema,
  fetchAssignees,
  fetchTicket,
  TicketCategory,
  type TicketDetail,
  ticketQuery,
  TicketStatus,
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
};

// The message for each invalid field, e.g. { assignedToId: "Choose an agent." }.
function errorsFor(values: Record<string, unknown>) {
  const result = assignTicketSchema.safeParse(values);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]));
}

describe("assignTicketSchema", () => {
  it("accepts a user id", () => {
    expect(assignTicketSchema.safeParse({ assignedToId: "user-asha" })).toEqual({
      success: true,
      data: { assignedToId: "user-asha" },
    });
  });

  it("accepts null, which unassigns the ticket", () => {
    expect(assignTicketSchema.parse({ assignedToId: null })).toEqual({ assignedToId: null });
  });

  it("trims spaces around the id", () => {
    expect(assignTicketSchema.parse({ assignedToId: "  user-asha " }).assignedToId).toBe(
      "user-asha",
    );
  });

  it.each([
    ["missing", {}],
    ["undefined", { assignedToId: undefined }],
    ["empty", { assignedToId: "" }],
    ["only spaces", { assignedToId: "   " }],
    ["a number", { assignedToId: 5 }],
    ["an object", { assignedToId: { id: "user-asha" } }],
    ["over 100 characters", { assignedToId: "x".repeat(101) }],
  ])("rejects an id that is %s", (_case, values) => {
    expect(errorsFor(values)).toEqual({ assignedToId: "Choose an agent." });
  });

  it("accepts an id of exactly 100 characters", () => {
    expect(errorsFor({ assignedToId: "x".repeat(100) })).toEqual({});
  });

  it("drops other fields, so only the assignee can change", () => {
    expect(
      assignTicketSchema.parse({ assignedToId: "user-asha", category: "GeneralQuestion" }),
    ).toEqual({ assignedToId: "user-asha" });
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

describe("assignTicket", () => {
  it("sends PATCH /tickets/:id with the assignee and returns the updated ticket", async () => {
    const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: { ticket } } as AxiosResponse);

    await expect(assignTicket("7", { assignedToId: "user-asha" })).resolves.toEqual(ticket);
    expect(patch).toHaveBeenCalledWith("/tickets/7", { assignedToId: "user-asha" });
  });

  it("sends null to unassign", async () => {
    const unassigned = { ...ticket, assignedTo: null };
    const patch = vi
      .spyOn(api, "patch")
      .mockResolvedValue({ data: { ticket: unassigned } } as AxiosResponse);

    await expect(assignTicket("7", { assignedToId: null })).resolves.toEqual(unassigned);
    expect(patch).toHaveBeenCalledWith("/tickets/7", { assignedToId: null });
  });

  it("encodes the id, so it can't change the URL path", async () => {
    const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: { ticket } } as AxiosResponse);

    await assignTicket("7/../users", { assignedToId: null });

    expect(patch).toHaveBeenCalledWith("/tickets/7%2F..%2Fusers", { assignedToId: null });
  });

  it("rejects when the server refuses", async () => {
    vi.spyOn(api, "patch").mockRejectedValue(new Error("Request failed with status code 400"));

    await expect(assignTicket("7", { assignedToId: "gone" })).rejects.toThrow("400");
  });
});

describe("fetchTicket / ticketQuery", () => {
  it("returns the ticket with its assignee, passing the signal", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: { ticket } } as AxiosResponse);
    const signal = new AbortController().signal;

    await expect(fetchTicket("7", signal)).resolves.toEqual(ticket);
    expect(get).toHaveBeenCalledWith("/tickets/7", { signal });
  });

  it("lives under the tickets key, so saving an assignment refreshes it", () => {
    expect(ticketQuery("7").queryKey).toEqual(["tickets", "detail", "7"]);
  });
});
