// Ticket list: GET /api/tickets and the Tickets page. Tickets come in through the
// inbound email webhook, like real support emails.
import type { APIRequestContext } from "@playwright/test";
import { admin, createUser, signInByApi } from "./helpers/auth";
import { createTicket } from "./helpers/inbound-email";
import { expect, test } from "./helpers/test";

// The largest page: more than the tickets one test run creates, so a test sees them all.
const ALL = "pageSize=100";

test.describe("GET /api/tickets", () => {
  test("returns tickets newest first", async ({ request, adminApi }) => {
    const first = await createTicket(request, { subject: "First email" });
    const second = await createTicket(request, { subject: "Second email" });
    const third = await createTicket(request, { subject: "Third email" });

    const response = await adminApi.get("/api/tickets");

    expect(response.status()).toBe(200);
    const { tickets, total, ...rest } = await response.json();
    expect(rest).toEqual({});
    expect(total).toBeGreaterThanOrEqual(3);
    // Nothing newer exists, so the three new tickets are at the top, newest first.
    expect(tickets.slice(0, 3).map((t: { id: number }) => t.id)).toEqual([
      third.id,
      second.id,
      first.id,
    ]);
    // The whole list is sorted by creation time, newest first.
    const times = tickets.map((t: { createdAt: string }) => new Date(t.createdAt).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  test("returns only the whitelisted fields", async ({ request, adminApi }) => {
    const created = await createTicket(request);

    const { tickets } = await (await adminApi.get("/api/tickets")).json();

    expect(tickets[0]).toEqual(created);
    // Fails when a new field is exposed, so that it gets reviewed.
    for (const ticket of tickets) {
      expect(Object.keys(ticket).sort()).toEqual([
        "category",
        "createdAt",
        "id",
        "status",
        "studentEmail",
        "studentName",
        "subject",
      ]);
    }
  });

  test("agents can list tickets too", async ({ request, newApi, agent }) => {
    const created = await createTicket(request);
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);

    const response = await agentApi.get("/api/tickets");

    expect(response.status()).toBe(200);
    expect((await response.json()).tickets[0].id).toBe(created.id);
  });

  test("sorts by subject in the database, both directions", async ({ request, adminApi }) => {
    // Lowercase ASCII with a shared random prefix, so collation can't change the order.
    const prefix = `sortcheck ${Date.now()}`;
    const b = await createTicket(request, { subject: `${prefix} b` });
    const c = await createTicket(request, { subject: `${prefix} c` });
    const a = await createTicket(request, { subject: `${prefix} a` });
    const ours = (tickets: { id: number }[]) =>
      tickets.map((t) => t.id).filter((id) => [a.id, b.id, c.id].includes(id));

    const asc = await adminApi.get(`/api/tickets?sortBy=subject&sortOrder=asc&${ALL}`);
    expect(asc.status()).toBe(200);
    expect(ours((await asc.json()).tickets)).toEqual([a.id, b.id, c.id]);

    const desc = await adminApi.get(`/api/tickets?sortBy=subject&sortOrder=desc&${ALL}`);
    expect(ours((await desc.json()).tickets)).toEqual([c.id, b.id, a.id]);
  });

  test("sorts oldest first and by id", async ({ request, adminApi }) => {
    await createTicket(request);
    await createTicket(request);

    const byDate = (await (await adminApi.get(`/api/tickets?sortBy=createdAt&sortOrder=asc&${ALL}`)).json())
      .tickets as { createdAt: string }[];
    const times = byDate.map((t) => new Date(t.createdAt).getTime());
    expect(times).toEqual([...times].sort((x, y) => x - y));

    const byId = (await (await adminApi.get(`/api/tickets?sortBy=id&sortOrder=asc&${ALL}`)).json())
      .tickets as { id: number }[];
    const ids = byId.map((t) => t.id);
    expect(ids).toEqual([...ids].sort((x, y) => x - y));
  });

  test("rejects an unknown sort field or order with 400", async ({ adminApi }) => {
    const response = await adminApi.get("/api/tickets?sortBy=body&sortOrder=sideways");

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid input",
      fields: {
        sortBy: "Unknown sort field.",
        sortOrder: "Sort order must be asc or desc.",
      },
    });
  });

  test("filters by status in the database", async ({ request, adminApi }) => {
    // Tickets from emails are always Open.
    const created = await createTicket(request);
    const ids = async (query: string) => {
      const response = await adminApi.get(`/api/tickets?${query}&${ALL}`);
      expect(response.status()).toBe(200);
      return (await response.json()).tickets as { id: number; status: string }[];
    };

    const open = await ids("status=Open");
    expect(open.map((t) => t.id)).toContain(created.id);
    expect(open.every((t) => t.status === "Open")).toBe(true);

    const resolved = await ids("status=Resolved&sortBy=subject&sortOrder=asc");
    expect(resolved.map((t) => t.id)).not.toContain(created.id);
    expect(resolved.every((t) => t.status === "Resolved")).toBe(true);
  });

  test("resolvedBy=ai lists the tickets the dashboard counts as resolved automatically", async ({
    request,
    adminApi,
  }) => {
    // Resolved by an agent (auto-resolve is off in e2e runs), so not by the AI.
    const created = await createTicket(request);
    const patched = await adminApi.patch(`/api/tickets/${created.id}`, {
      data: { status: "Resolved" },
    });
    expect(patched.status()).toBe(200);

    const response = await adminApi.get(`/api/tickets?resolvedBy=ai&${ALL}`);
    expect(response.status()).toBe(200);
    const { tickets, total } = await response.json();
    expect(tickets.map((t: { id: number }) => t.id)).not.toContain(created.id);
    const dashboard = await (await adminApi.get("/api/dashboard")).json();
    expect(total).toBe(dashboard.resolvedByAi);

    const invalid = await adminApi.get("/api/tickets?resolvedBy=agent");
    expect(invalid.status()).toBe(400);
    expect(await invalid.json()).toEqual({
      error: "Invalid input",
      fields: { resolvedBy: "Unknown resolver." },
    });
  });

  test("filters by subject and by sender name or email, ignoring case", async ({
    request,
    adminApi,
  }) => {
    const tag = `${Date.now()}`;
    const refund = await createTicket(request, {
      subject: `Refund please ${tag}`,
      from: { email: `filter.${tag}@example.com`, name: `Filter Person ${tag}` },
    });
    const login = await createTicket(request, { subject: `Login broken ${tag}` });
    const ids = async (query: string) => {
      const response = await adminApi.get(`/api/tickets?${query}&${ALL}`);
      expect(response.status()).toBe(200);
      return ((await response.json()).tickets as { id: number }[]).map((t) => t.id);
    };

    expect(await ids(`subject=${encodeURIComponent(`REFUND PLEASE ${tag}`)}`)).toEqual([refund.id]);
    expect(await ids(`subject=${tag}`)).toEqual([login.id, refund.id]);
    // Sender matches the name...
    expect(await ids(`sender=${encodeURIComponent(`person ${tag}`)}`)).toEqual([refund.id]);
    // ...or the email.
    expect(await ids(`sender=filter.${tag}%40example`)).toEqual([refund.id]);
    // Filters combine.
    expect(await ids(`subject=login&sender=filter.${tag}`)).toEqual([]);
    expect(await ids(`subject=${tag}&sender=filter.${tag}&status=Open`)).toEqual([refund.id]);
    // "%" and "_" are plain text, not wildcards.
    expect(await ids(`subject=%25${tag}`)).toEqual([]);
    expect(await ids(`subject=Refund_please`)).toEqual([]);
    // A blank filter is no filter.
    expect((await ids("subject=%20%20")).length).toBeGreaterThanOrEqual(2);
  });

  test("rejects a filter over 200 characters with 400", async ({ adminApi }) => {
    const response = await adminApi.get(`/api/tickets?sender=${"x".repeat(201)}`);

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid input",
      fields: { sender: "Filter must be at most 200 characters." },
    });
  });

  test("filters by category; uncategorized tickets only show without a category filter", async ({
    request,
    adminApi,
  }) => {
    // Tickets from emails have no category until the AI or an agent sets one, so they never
    // match a category filter.
    const created = await createTicket(request);
    const tickets = async (query: string) => {
      const response = await adminApi.get(`/api/tickets?${query}&${ALL}`);
      expect(response.status()).toBe(200);
      return (await response.json()).tickets as { id: number; category: string | null }[];
    };

    const all = await tickets("");
    expect(all.find((t) => t.id === created.id)?.category).toBeNull();

    const refunds = await tickets("category=RefundRequest&status=Open");
    expect(refunds.map((t) => t.id)).not.toContain(created.id);
    expect(refunds.every((t) => t.category === "RefundRequest")).toBe(true);
  });

  test("sorts by category with uncategorized tickets last in both directions", async ({
    request,
    adminApi,
  }) => {
    await createTicket(request);
    const order = ["GeneralQuestion", "TechnicalQuestion", "RefundRequest", null];
    for (const sortOrder of ["asc", "desc"]) {
      const response = await adminApi.get(`/api/tickets?sortBy=category&sortOrder=${sortOrder}&${ALL}`);
      expect(response.status()).toBe(200);
      const categories = ((await response.json()).tickets as { category: string | null }[]).map(
        (t) => t.category,
      );
      // Nulls are last; the categories before them follow the enum order (or its reverse).
      const firstNull = categories.indexOf(null);
      expect(categories.slice(firstNull).every((c) => c === null)).toBe(true);
      const ranks = categories.slice(0, firstNull).map((c) => order.indexOf(c));
      const sorted = [...ranks].sort((a, b) => (sortOrder === "asc" ? a - b : b - a));
      expect(ranks).toEqual(sorted);
    }
  });

  test("rejects an unknown category with 400", async ({ adminApi }) => {
    const response = await adminApi.get("/api/tickets?category=Spam");

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid input",
      fields: { category: "Unknown category." },
    });
  });

  // Tickets auto-resolve is working on are never listed, so they can't be filtered for either.
  for (const status of ["New", "Processing"]) {
    test(`rejects status=${status} with 400`, async ({ adminApi }) => {
      const response = await adminApi.get(`/api/tickets?status=${status}`);

      expect(response.status()).toBe(400);
      expect(await response.json()).toEqual({
        error: "Invalid input",
        fields: { status: "Unknown status." },
      });
    });
  }

  test("rejects an unknown status with 400", async ({ adminApi }) => {
    const response = await adminApi.get("/api/tickets?status=Deleted");

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid input",
      fields: { status: "Unknown status." },
    });
  });

  test("returns one page at a time, with the total", async ({ request, adminApi }) => {
    // Five tickets with a unique subject, so the filter gives exactly these, newest first.
    const tag = `paging ${Date.now()}`;
    const created = [];
    for (let i = 1; i <= 5; i++) created.push(await createTicket(request, { subject: `${tag} ${i}` }));
    const newestFirst = created.map((t) => t.id).reverse();
    const page = async (query: string) => {
      const response = await adminApi.get(`/api/tickets?subject=${encodeURIComponent(tag)}&${query}`);
      expect(response.status()).toBe(200);
      const body = await response.json();
      return { ids: (body.tickets as { id: number }[]).map((t) => t.id), total: body.total };
    };

    expect(await page("pageSize=2")).toEqual({ ids: newestFirst.slice(0, 2), total: 5 });
    expect(await page("pageSize=2&page=2")).toEqual({ ids: newestFirst.slice(2, 4), total: 5 });
    expect(await page("pageSize=2&page=3")).toEqual({ ids: newestFirst.slice(4), total: 5 });
    // Past the end: no tickets, but the real total.
    expect(await page("pageSize=2&page=4")).toEqual({ ids: [], total: 5 });
    // Default page size is 20.
    expect((await page("")).ids).toEqual(newestFirst);
  });

  test("defaults to 20 tickets per page", async ({ request, adminApi }) => {
    for (let i = 0; i < 21; i++) await createTicket(request);

    const { tickets, total } = await (await adminApi.get("/api/tickets")).json();

    expect(tickets).toHaveLength(20);
    expect(total).toBeGreaterThanOrEqual(21);
  });

  test("rejects an invalid page or page size with 400", async ({ adminApi }) => {
    const response = await adminApi.get("/api/tickets?page=0&pageSize=101");

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid input",
      fields: {
        page: "Page must be a whole number of at least 1.",
        pageSize: "Page size must be between 1 and 100.",
      },
    });
    expect((await adminApi.get("/api/tickets?page=abc")).status()).toBe(400);
  });

  test("a logged-out visitor gets 401", async ({ request }) => {
    const response = await request.get("/api/tickets");

    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });
});

test.describe("GET /api/tickets/:id", () => {
  test("returns one ticket with its email text and only the whitelisted fields", async ({
    request,
    adminApi,
  }) => {
    const created = await createTicket(request, { text: "Line one\nLine two" });

    const response = await adminApi.get(`/api/tickets/${created.id}`);

    expect(response.status()).toBe(200);
    const { ticket, ...rest } = await response.json();
    expect(rest).toEqual({});
    expect(ticket).toEqual({
      ...created,
      body: "Line one\nLine two",
      updatedAt: expect.any(String),
      assignedTo: null,
      replies: [],
    });
    // Fails when a new field is exposed, so that it gets reviewed.
    expect(Object.keys(ticket).sort()).toEqual([
      "assignedTo",
      "body",
      "category",
      "createdAt",
      "id",
      "replies",
      "status",
      "studentEmail",
      "studentName",
      "subject",
      "updatedAt",
    ]);
  });

  test("agents can open a ticket too", async ({ request, newApi, agent }) => {
    const created = await createTicket(request);
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);

    const response = await agentApi.get(`/api/tickets/${created.id}`);

    expect(response.status()).toBe(200);
    expect((await response.json()).ticket.id).toBe(created.id);
  });

  test("answers 404 for an unknown or invalid id", async ({ adminApi }) => {
    for (const id of ["2000000000", "abc", "0", "-1", "1.5", "99999999999"]) {
      const response = await adminApi.get(`/api/tickets/${id}`);
      expect(response.status(), id).toBe(404);
      expect(await response.json()).toEqual({ error: "Ticket not found." });
    }
  });

  test("a logged-out visitor gets 401", async ({ request }) => {
    const created = await createTicket(request);

    const response = await request.get(`/api/tickets/${created.id}`);

    expect(response.status()).toBe(401);
  });
});

test.describe("changing status and category", () => {
  test("PATCH changes the status and the category, together or one at a time", async ({
    request,
    adminApi,
  }) => {
    const created = await createTicket(request);

    const both = await adminApi.patch(`/api/tickets/${created.id}`, {
      data: { status: "Resolved", category: "TechnicalQuestion" },
    });
    expect(both.status()).toBe(200);
    const updated = (await both.json()).ticket;
    expect(updated).toMatchObject({ status: "Resolved", category: "TechnicalQuestion" });
    // Changing a ticket moves its "Last updated" time.
    expect(new Date(updated.updatedAt).getTime()).toBeGreaterThan(
      new Date(created.createdAt).getTime(),
    );

    const closed = await adminApi.patch(`/api/tickets/${created.id}`, { data: { status: "Closed" } });
    // Fields left out keep their value.
    expect((await closed.json()).ticket).toMatchObject({
      status: "Closed",
      category: "TechnicalQuestion",
      assignedTo: null,
    });
    const saved = (await (await adminApi.get(`/api/tickets/${created.id}`)).json()).ticket;
    expect(saved).toMatchObject({ status: "Closed", category: "TechnicalQuestion" });
  });

  test("category null (None) clears the category", async ({ request, adminApi }) => {
    const created = await createTicket(request, { category: "RefundRequest" });

    const response = await adminApi.patch(`/api/tickets/${created.id}`, {
      data: { category: null },
    });

    expect(response.status()).toBe(200);
    expect((await response.json()).ticket.category).toBeNull();
    const saved = (await (await adminApi.get(`/api/tickets/${created.id}`)).json()).ticket;
    expect(saved.category).toBeNull();
  });

  test("agents can change the status and category", async ({ request, newApi, agent }) => {
    const created = await createTicket(request);
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);

    const response = await agentApi.patch(`/api/tickets/${created.id}`, {
      data: { status: "Resolved", category: "RefundRequest" },
    });

    expect(response.status()).toBe(200);
    expect((await response.json()).ticket).toMatchObject({
      status: "Resolved",
      category: "RefundRequest",
    });
  });

  test("rejects an unknown status or category, or no change, with 400", async ({
    request,
    adminApi,
  }) => {
    const created = await createTicket(request, { category: "GeneralQuestion" });
    const patch = (data: object) => adminApi.patch(`/api/tickets/${created.id}`, { data });

    const unknown = await patch({ status: "Deleted", category: "Spam" });
    expect(unknown.status()).toBe(400);
    expect(await unknown.json()).toEqual({
      error: "Invalid input",
      fields: { status: "Unknown status.", category: "Unknown category." },
    });

    const nothing = await patch({});
    expect(nothing.status()).toBe(400);
    expect(await nothing.json()).toEqual({
      error: "Invalid input",
      fields: { body: "Nothing to change." },
    });

    // Other fields can't be changed and don't count as a change.
    const subject = await patch({ subject: "Changed" });
    expect(subject.status()).toBe(400);

    // Nothing was saved.
    const saved = (await (await adminApi.get(`/api/tickets/${created.id}`)).json()).ticket;
    expect(saved).toMatchObject({ status: "Open", category: "GeneralQuestion", subject: created.subject });
  });

  test("a change shows in the ticket list's filters", async ({ request, adminApi }) => {
    const tag = `status change ${Date.now()}`;
    const created = await createTicket(request, { subject: tag });
    await adminApi.patch(`/api/tickets/${created.id}`, {
      data: { status: "Resolved", category: "RefundRequest" },
    });

    const list = async (query: string) =>
      ((await (await adminApi.get(`/api/tickets?subject=${encodeURIComponent(tag)}&${query}`)).json())
        .tickets as { id: number }[]).map((t) => t.id);

    expect(await list("status=Resolved&category=RefundRequest")).toEqual([created.id]);
    expect(await list("status=Open")).toEqual([]);
  });
});

test.describe("assigning tickets", () => {
  // The exact fields of the detail response (and of the assignee in it).
  const DETAIL_KEYS = [
    "assignedTo",
    "body",
    "category",
    "createdAt",
    "id",
    "replies",
    "status",
    "studentEmail",
    "studentName",
    "subject",
    "updatedAt",
  ];

  test("GET /api/tickets/assignees lists admins and agents, id and name only", async ({
    adminApi,
    agent,
  }) => {
    const response = await adminApi.get("/api/tickets/assignees");

    expect(response.status()).toBe(200);
    const { assignees, ...rest } = await response.json();
    expect(rest).toEqual({});
    expect(assignees).toContainEqual({ id: agent.id, name: agent.name });
    for (const assignee of assignees) expect(Object.keys(assignee).sort()).toEqual(["id", "name"]);
  });

  test("the AI agent is not an assignee and can't be assigned by hand", async ({
    request,
    adminApi,
  }) => {
    const { assignees } = await (await adminApi.get("/api/tickets/assignees")).json();
    expect(assignees).not.toContainEqual(expect.objectContaining({ id: "ai-agent" }));

    const created = await createTicket(request);
    const response = await adminApi.patch(`/api/tickets/${created.id}`, {
      data: { assignedToId: "ai-agent" },
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid input",
      fields: { assignedToId: "Unknown agent." },
    });
  });

  test("agents can list assignees; logged-out visitors get 401", async ({ request, newApi, agent }) => {
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);

    expect((await agentApi.get("/api/tickets/assignees")).status()).toBe(200);
    expect((await request.get("/api/tickets/assignees")).status()).toBe(401);
  });

  test("assigns a ticket to an agent and unassigns it", async ({ request, adminApi, agent }) => {
    const created = await createTicket(request);

    const assigned = await adminApi.patch(`/api/tickets/${created.id}`, {
      data: { assignedToId: agent.id },
    });
    expect(assigned.status()).toBe(200);
    const { ticket, ...rest } = await assigned.json();
    expect(rest).toEqual({});
    expect(Object.keys(ticket).sort()).toEqual(DETAIL_KEYS);
    expect(ticket.assignedTo).toEqual({ id: agent.id, name: agent.name });
    const saved = await (await adminApi.get(`/api/tickets/${created.id}`)).json();
    expect(saved.ticket.assignedTo).toEqual({ id: agent.id, name: agent.name });

    const unassigned = await adminApi.patch(`/api/tickets/${created.id}`, {
      data: { assignedToId: null },
    });
    expect(unassigned.status()).toBe(200);
    expect((await unassigned.json()).ticket.assignedTo).toBeNull();
  });

  test("an agent can assign a ticket to themselves", async ({ request, newApi, agent }) => {
    const created = await createTicket(request);
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);

    const response = await agentApi.patch(`/api/tickets/${created.id}`, {
      data: { assignedToId: agent.id },
    });

    expect(response.status()).toBe(200);
    expect((await response.json()).ticket.assignedTo.id).toBe(agent.id);
  });

  test("assignedTo=me lists only the tickets assigned to the logged-in user", async ({
    request,
    adminApi,
    newApi,
    agent,
  }) => {
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);
    const before = await (await agentApi.get("/api/dashboard")).json();
    const mine = await createTicket(request);
    const unassigned = await createTicket(request);
    const admins = await createTicket(request);
    expect(
      (await agentApi.patch(`/api/tickets/${mine.id}`, { data: { assignedToId: agent.id } })).status(),
    ).toBe(200);
    const { user: adminUser } = await (await adminApi.get("/api/me")).json();
    await adminApi.patch(`/api/tickets/${admins.id}`, { data: { assignedToId: adminUser.id } });

    const response = await agentApi.get(`/api/tickets?assignedTo=me&${ALL}`);

    expect(response.status()).toBe(200);
    const { tickets, total } = await response.json();
    const ids = tickets.map((t: { id: number }) => t.id);
    expect(ids).toContain(mine.id);
    expect(ids).not.toContain(unassigned.id);
    expect(ids).not.toContain(admins.id);
    expect(total).toBe(tickets.length);
    // The sidebar count: Open tickets assigned to the agent.
    const after = await (await agentApi.get("/api/dashboard")).json();
    expect(after.myOpenTickets).toBe(before.myOpenTickets + 1);

    const invalid = await agentApi.get("/api/tickets?assignedTo=someone-else");
    expect(invalid.status()).toBe(400);
    expect(await invalid.json()).toEqual({
      error: "Invalid input",
      fields: { assignedTo: "Unknown assignee." },
    });
  });

  test("rejects an unknown or deleted agent, or a bad body, with 400", async ({
    request,
    adminApi,
    agent,
  }) => {
    const created = await createTicket(request);
    const unknown = await adminApi.patch(`/api/tickets/${created.id}`, {
      data: { assignedToId: "no-such-user" },
    });
    expect(unknown.status()).toBe(400);
    expect(await unknown.json()).toEqual({
      error: "Invalid input",
      fields: { assignedToId: "Unknown agent." },
    });

    expect((await adminApi.delete(`/api/users/${agent.id}`)).status()).toBe(204);
    const deleted = await adminApi.patch(`/api/tickets/${created.id}`, {
      data: { assignedToId: agent.id },
    });
    expect(deleted.status()).toBe(400);

    for (const data of [{ assignedToId: "" }, { assignedToId: 5 }]) {
      const response = await adminApi.patch(`/api/tickets/${created.id}`, { data });
      expect(response.status(), JSON.stringify(data)).toBe(400);
      expect(await response.json()).toEqual({
        error: "Invalid input",
        fields: { assignedToId: "Choose an agent." },
      });
    }
  });

  test("answers 404 for an unknown or invalid ticket id; 401 when logged out", async ({
    request,
    adminApi,
  }) => {
    for (const id of ["2000000000", "abc"]) {
      const response = await adminApi.patch(`/api/tickets/${id}`, { data: { assignedToId: null } });
      expect(response.status(), id).toBe(404);
      expect(await response.json()).toEqual({ error: "Ticket not found." });
    }
    const created = await createTicket(request);
    const loggedOut = await request.patch(`/api/tickets/${created.id}`, {
      data: { assignedToId: null },
    });
    expect(loggedOut.status()).toBe(401);
  });

  test("an agent can't reassign a Closed ticket; the assignee stays after a reload", async ({
    page,
    context,
    request,
    adminApi,
    newApi,
    agent,
  }) => {
    const other = await createUser(adminApi);
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);
    const url = `/api/tickets/${(await createTicket(request)).id}`;
    await adminApi.patch(url, { data: { assignedToId: agent.id } });
    await adminApi.patch(url, { data: { status: "Closed" } });

    const response = await agentApi.patch(url, { data: { assignedToId: other.id } });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid input",
      fields: {
        assignedToId: "A resolved or closed ticket can't be reassigned. Reopen it first.",
      },
    });

    await signInByApi(context.request, agent);
    await page.goto(url.replace("/api", ""));
    const assignee = page.getByRole("combobox", { name: "Assigned to" });
    await expect(assignee).toContainText(agent.name);
    await page.reload();
    await expect(assignee).toContainText(agent.name);
    await expect(assignee).toBeDisabled();
  });

  test("an admin assigning a Closed ticket reopens it; it stays Open after a reload", async ({
    page,
    context,
    request,
    adminApi,
    agent,
  }) => {
    const { id } = await createTicket(request);
    await adminApi.patch(`/api/tickets/${id}`, { data: { status: "Closed" } });
    await signInByApi(context.request, admin);
    await page.goto(`/tickets/${id}`);
    const status = page.getByRole("combobox", { name: "Status" });
    const assignee = page.getByRole("combobox", { name: "Assigned to" });
    await expect(status).toContainText("Closed");

    await assignee.click();
    await page.getByRole("option", { name: agent.name, exact: true }).click();

    await expect(status).toContainText("Open");
    await page.reload();
    await expect(status).toContainText("Open");
    await expect(assignee).toContainText(agent.name);
  });

  test("deleting an agent unassigns their tickets and removes them from assignees", async ({
    request,
    adminApi,
    agent,
  }) => {
    const created = await createTicket(request);
    await adminApi.patch(`/api/tickets/${created.id}`, { data: { assignedToId: agent.id } });

    expect((await adminApi.delete(`/api/users/${agent.id}`)).status()).toBe(204);

    const { ticket } = await (await adminApi.get(`/api/tickets/${created.id}`)).json();
    expect(ticket.assignedTo).toBeNull();
    const { assignees } = await (await adminApi.get("/api/tickets/assignees")).json();
    expect((assignees as { id: string }[]).map((a) => a.id)).not.toContain(agent.id);
  });
});

test.describe("deleting tickets", () => {
  test("an admin deletes a ticket on its page; it is gone from the list and the API", async ({
    page,
    context,
    request,
    adminApi,
  }) => {
    const { id, subject } = await createTicket(request, { subject: `Delete me ${Date.now()}` });
    await signInByApi(context.request, admin);
    await page.goto(`/tickets/${id}`);
    await page.getByRole("button", { name: "Delete ticket" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();

    await expect(page).toHaveURL(/\/tickets$/);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Tickets" })).toBeVisible();
    await expect(page.getByRole("link", { name: subject })).toHaveCount(0);

    const list = await adminApi.get("/api/tickets", { params: { subject } });
    expect((await list.json()).total).toBe(0);
    // Every ticket endpoint treats it as unknown.
    const url = `/api/tickets/${id}`;
    expect((await adminApi.get(url)).status()).toBe(404);
    expect((await adminApi.patch(url, { data: { status: "Closed" } })).status()).toBe(404);
    expect((await adminApi.post(`${url}/replies`, { data: { body: "Hi" } })).status()).toBe(404);
    expect((await adminApi.delete(url)).status()).toBe(404);
  });

  test("an admin restores a deleted ticket; it is back in the list and the numbers", async ({
    page,
    context,
    request,
    adminApi,
  }) => {
    const total = async () => (await (await adminApi.get("/api/dashboard")).json()).totalTickets;
    const { id, subject } = await createTicket(request, { subject: `Restore me ${Date.now()}` });
    const before = await total();
    await adminApi.patch(`/api/tickets/${id}`, { data: { status: "Closed" } });
    await adminApi.delete(`/api/tickets/${id}`);
    expect(await total()).toBe(before - 1);

    const deleted = await (await adminApi.get("/api/tickets/deleted")).json();
    expect(deleted.tickets[0].id).toBe(id);
    // Fails when a new field is exposed, so that it gets reviewed.
    expect(Object.keys(deleted.tickets[0]).sort()).toEqual([
      "category",
      "createdAt",
      "deletedAt",
      "id",
      "status",
      "studentEmail",
      "studentName",
      "subject",
    ]);

    await signInByApi(context.request, admin);
    await page.goto("/deleted-tickets");
    await page.getByRole("button", { name: `Restore ticket #${id}`, exact: true }).click();
    await expect(page.getByText(subject)).toHaveCount(0);

    await page.goto("/tickets");
    await expect(page.getByRole("link", { name: subject })).toBeVisible();
    expect(await total()).toBe(before);
    expect((await (await adminApi.get(`/api/tickets/${id}`)).json()).ticket.status).toBe("Closed");
    // Not deleted any more.
    expect((await adminApi.post(`/api/tickets/${id}/restore`)).status()).toBe(404);
  });

  test("only admins see and restore deleted tickets", async ({
    page,
    context,
    request,
    newApi,
    agent,
    adminApi,
  }) => {
    const { id } = await createTicket(request);
    await adminApi.delete(`/api/tickets/${id}`);
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);

    for (const [api, status] of [[agentApi, 403], [request, 401]] as const) {
      expect((await api.get("/api/tickets/deleted")).status()).toBe(status);
      expect((await api.post(`/api/tickets/${id}/restore`)).status()).toBe(status);
    }
    expect((await adminApi.get(`/api/tickets/${id}`)).status()).toBe(404);
    expect((await adminApi.get("/api/tickets/deleted?page=0")).status()).toBe(400);
    expect((await adminApi.post("/api/tickets/abc/restore")).status()).toBe(404);

    await signInByApi(context.request, agent);
    await page.goto("/deleted-tickets");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: "Deleted tickets" })).toHaveCount(0);
  });

  test("agents get 403 and logged-out visitors 401; an unknown or invalid id is 404", async ({
    request,
    newApi,
    agent,
    adminApi,
  }) => {
    const { id } = await createTicket(request);
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);

    expect((await agentApi.delete(`/api/tickets/${id}`)).status()).toBe(403);
    expect((await request.delete(`/api/tickets/${id}`)).status()).toBe(401);
    expect((await adminApi.get(`/api/tickets/${id}`)).status()).toBe(200);
    expect((await adminApi.delete("/api/tickets/999999999")).status()).toBe(404);
    expect((await adminApi.delete("/api/tickets/abc")).status()).toBe(404);
  });

  test("deleting a ticket removes the assignee's notification", async ({
    request,
    newApi,
    agent,
    adminApi,
  }) => {
    const { id } = await createTicket(request);
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);
    await adminApi.patch(`/api/tickets/${id}`, { data: { assignedToId: agent.id } });
    expect((await (await agentApi.get("/api/notifications")).json()).unreadCount).toBe(1);

    expect((await adminApi.delete(`/api/tickets/${id}`)).status()).toBe(204);
    expect(await (await agentApi.get("/api/notifications")).json()).toEqual({
      notifications: [],
      unreadCount: 0,
    });
  });
});

test.describe("replying to tickets", () => {
  const reply = (api: APIRequestContext, id: number | string, data: object) =>
    api.post(`/api/tickets/${id}/replies`, { data });

  test("POST adds a reply from the logged-in agent; only whitelisted fields come back", async ({
    request,
    newApi,
    agent,
  }) => {
    const created = await createTicket(request);
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);

    const response = await reply(agentApi, created.id, { body: "  Line one\nLine two  " });

    expect(response.status()).toBe(201);
    const { ticket } = await response.json();
    expect(ticket.status).toBe("Open");
    expect(ticket.replies).toEqual([
      {
        id: expect.any(Number),
        body: "Line one\nLine two",
        createdAt: expect.any(String),
        fromStudent: false,
        fromAi: false,
        author: { id: agent.id, name: agent.name, image: null },
      },
    ]);
    // Fails when a new field is exposed, so that it gets reviewed.
    expect(Object.keys(ticket.replies[0]).sort()).toEqual([
      "author",
      "body",
      "createdAt",
      "fromAi",
      "fromStudent",
      "id",
    ]);
    expect(Object.keys(ticket.replies[0].author).sort()).toEqual(["id", "image", "name"]);
    // Moving "Last updated".
    expect(Date.parse(ticket.updatedAt)).toBeGreaterThan(Date.parse(created.createdAt));
  });

  test("GET returns the replies oldest first", async ({ request, adminApi }) => {
    const created = await createTicket(request);
    for (const body of ["first", "second", "third"]) {
      expect((await reply(adminApi, created.id, { body })).status()).toBe(201);
    }

    const { ticket } = await (await adminApi.get(`/api/tickets/${created.id}`)).json();

    expect(ticket.replies.map((r: { body: string }) => r.body)).toEqual([
      "first",
      "second",
      "third",
    ]);
  });

  test("rejects an empty or too long reply with 400", async ({
    request,
    adminApi,
  }) => {
    const created = await createTicket(request);
    const cases: [object, Record<string, string>][] = [
      [{}, { body: "Write a reply." }],
      [{ body: "   " }, { body: "Write a reply." }],
      [{ body: 5 }, { body: "Write a reply." }],
      [{ body: "x".repeat(10_001) }, { body: "Reply must be at most 10,000 characters." }],
    ];
    for (const [data, fields] of cases) {
      const response = await reply(adminApi, created.id, data);
      expect(response.status(), JSON.stringify(data).slice(0, 50)).toBe(400);
      expect(await response.json()).toEqual({ error: "Invalid input", fields });
    }
    expect((await reply(adminApi, created.id, { body: "x".repeat(10_000) })).status()).toBe(201);

    const { ticket } = await (await adminApi.get(`/api/tickets/${created.id}`)).json();
    expect(ticket.replies).toHaveLength(1);
  });

  test("answers 404 for an unknown or invalid ticket id; 401 when logged out", async ({
    request,
    adminApi,
  }) => {
    for (const id of ["2000000000", "abc", "0"]) {
      const response = await reply(adminApi, id, { body: "Hi" });
      expect(response.status(), id).toBe(404);
      expect(await response.json()).toEqual({ error: "Ticket not found." });
    }

    const created = await createTicket(request);
    expect((await reply(request, created.id, { body: "Hi" })).status()).toBe(401);
  });

  test("a deleted agent's replies keep their name", async ({ request, adminApi, newApi, agent }) => {
    const created = await createTicket(request);
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);
    expect((await reply(agentApi, created.id, { body: "Hello" })).status()).toBe(201);

    expect((await adminApi.delete(`/api/users/${agent.id}`)).ok()).toBe(true);

    const { ticket } = await (await adminApi.get(`/api/tickets/${created.id}`)).json();
    expect(ticket.replies[0].author).toEqual({ id: agent.id, name: agent.name, image: null });
  });
});

test.describe("ticket detail page", () => {
  // The form, thread and their checks are unit tested (components/TicketReplies.test.tsx);
  // this covers the real round trip: the reply is saved and comes back after a reload.
  test("an agent's reply is saved and stays after a reload", async ({
    page,
    context,
    request,
    agent,
  }) => {
    const ticket = await createTicket(request);
    await signInByApi(context.request, agent);
    await page.goto(`/tickets/${ticket.id}`);

    await page.getByRole("textbox", { name: "Your reply" }).fill("We are looking into it.");
    await page.getByRole("button", { name: "Send reply" }).click();
    await expect(page.getByRole("region", { name: "Replies (1)" })).toBeVisible();

    await page.reload();
    const thread = page.getByRole("region", { name: "Replies (1)" });
    await expect(thread).toContainText("We are looking into it.");
    await expect(thread).toContainText(agent.name);
  });

  test("an agent changes the status and category; they stay after a reload", async ({
    page,
    context,
    request,
    agent,
  }) => {
    const ticket = await createTicket(request, { subject: `status ui ${Date.now()}` });
    await signInByApi(context.request, agent);
    await page.goto(`/tickets/${ticket.id}`);
    const status = page.getByRole("combobox", { name: "Status" });
    const category = page.getByRole("combobox", { name: "Category" });
    await expect(status).toContainText("Open");
    await expect(category).toContainText("None");

    await status.click();
    await page.getByRole("option", { name: "Resolved" }).click();
    await expect(status).toContainText("Resolved");
    await expect(status).toBeEnabled();

    await category.click();
    await page.getByRole("option", { name: "Technical question" }).click();
    await expect(category).toContainText("Technical question");
    await expect(category).toBeEnabled();

    await page.reload();
    await expect(status).toContainText("Resolved");
    await expect(category).toContainText("Technical question");

    // The list shows the change too.
    await page.getByRole("link", { name: "Back to tickets" }).click();
    const row = page.getByRole("row").filter({ hasText: ticket.subject }).first();
    await expect(row).toContainText("Resolved");
    await expect(row).toContainText("Technical question");

    // "None" clears the category again; the list shows it as Uncategorized.
    await row.getByRole("link", { name: ticket.subject }).click();
    await category.click();
    await page.getByRole("option", { name: "None" }).click();
    await expect(category).toContainText("None");
    await expect(category).toBeEnabled();
    await page.getByRole("link", { name: "Back to tickets" }).click();
    await expect(row).toContainText("Uncategorized");
  });
  test("an agent assigns a ticket to themselves; it stays after a reload", async ({
    page,
    context,
    request,
    agent,
  }) => {
    const ticket = await createTicket(request);
    await signInByApi(context.request, agent);
    await page.goto(`/tickets/${ticket.id}`);
    const assignee = page.getByRole("combobox", { name: "Assigned to" });
    await expect(assignee).toContainText("Unassigned");
    await expect(assignee).toBeEnabled();

    await assignee.click();
    await page.getByRole("option", { name: agent.name, exact: true }).click();

    await expect(assignee).toContainText(agent.name);
    await page.reload();
    await expect(assignee).toContainText(agent.name);

    await assignee.click();
    await page.getByRole("option", { name: "Unassigned" }).click();
    await expect(assignee).toContainText("Unassigned");
    await page.reload();
    await expect(assignee).toContainText("Unassigned");
  });
  test("clicking a subject opens the ticket, and Back returns to the filtered list", async ({
    page,
    context,
    request,
    agent,
  }) => {
    const tag = `detail ${Date.now()}`;
    const ticket = await createTicket(request, {
      subject: `${tag} certificate`,
      text: "Where can I download my certificate?",
    });
    await signInByApi(context.request, agent);
    await page.goto(`/tickets?subject=${encodeURIComponent(tag)}`);

    await page.getByRole("table", { name: "Tickets" }).getByRole("link", { name: ticket.subject }).click();

    await expect(page).toHaveURL(`/tickets/${ticket.id}`);
    await expect(page.getByText("Where can I download my certificate?")).toBeVisible();

    await page.getByRole("link", { name: "Back to tickets" }).click();
    await expect(page).toHaveURL(new RegExp(`/tickets\\?subject=`));
    await expect(page.getByRole("searchbox", { name: "Filter by subject" })).toHaveValue(tag);
  });
});

// Sorting, filtering and pagination are unit tested (pages/TicketsPage.test.tsx) and checked
// against the database by the GET /api/tickets tests above.
test.describe("tickets page", () => {
  test("an agent opens Tickets from the navbar and sees the newest ticket first", async ({
    page,
    context,
    request,
    agent,
  }) => {
    const older = await createTicket(request, { subject: "Older question" });
    const newer = await createTicket(request, {
      subject: "Newer question",
      from: { email: "newest.student@example.com", name: "Newest Student" },
    });
    await signInByApi(context.request, agent);
    await page.goto("/");

    await page.getByRole("navigation").getByRole("link", { name: /^Tickets/ }).click();

    await expect(page).toHaveURL("/tickets");
    await expect(page.getByRole("heading", { level: 1, name: "Tickets" })).toBeVisible();
    const table = page.getByRole("table", { name: "Tickets" });
    await expect(table).toHaveAttribute("aria-busy", "false");
    const rows = table.getByRole("row");
    // Row 0 is the header.
    await expect(rows.nth(1)).toContainText(`${newer.id}`);
    await expect(rows.nth(1)).toContainText("Newer question");
    await expect(rows.nth(1)).toContainText("Newest Student");
    await expect(rows.nth(1)).toContainText("newest.student@example.com");
    await expect(rows.nth(1)).toContainText("Open");
    await expect(rows.nth(2)).toContainText("Older question");
    await expect(rows.nth(2)).toContainText(`${older.id}`);
  });

  test("a new email shows up after reloading the page", async ({ page, context, request }) => {
    await signInByApi(context.request, admin);
    await page.goto("/tickets");
    await expect(page.getByRole("table", { name: "Tickets" })).toHaveAttribute("aria-busy", "false");

    const ticket = await createTicket(request, { subject: "Arrived while the page was open" });
    await page.reload();

    await expect(page.getByRole("table", { name: "Tickets" }).getByRole("row").nth(1)).toContainText(
      ticket.subject,
    );
  });
});
