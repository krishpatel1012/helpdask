// Ticket list: GET /api/tickets and the Tickets page. Tickets come in through the
// inbound email webhook, like real support emails.
import type { APIRequestContext } from "@playwright/test";
import { admin, signInByApi } from "./helpers/auth";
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
        author: { id: agent.id, name: agent.name },
      },
    ]);
    // Fails when a new field is exposed, so that it gets reviewed.
    expect(Object.keys(ticket.replies[0]).sort()).toEqual(["author", "body", "createdAt", "id"]);
    expect(Object.keys(ticket.replies[0].author).sort()).toEqual(["id", "name"]);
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
    expect(ticket.replies[0].author).toEqual({ id: agent.id, name: agent.name });
  });
});

test.describe("ticket detail page", () => {
  test("an agent sends replies; the thread stays after a reload", async ({
    page,
    context,
    request,
    agent,
  }) => {
    const ticket = await createTicket(request);
    await signInByApi(context.request, agent);
    await page.goto(`/tickets/${ticket.id}`);
    const box = page.getByRole("textbox", { name: "Your reply" });
    await expect(page.getByText("No replies yet.")).toBeVisible();

    // An empty reply is not sent.
    await page.getByRole("button", { name: "Send reply" }).click();
    await expect(page.getByText("Write a reply.")).toBeVisible();

    await box.fill("We are looking into it.");
    await page.getByRole("button", { name: "Send reply" }).click();
    const thread = page.getByRole("region", { name: "Replies (1)" });
    await expect(thread).toContainText("We are looking into it.");
    await expect(thread).toContainText(agent.name);
    await expect(box).toHaveValue("");

    await box.fill("Refund done.");
    await page.getByRole("button", { name: "Send reply" }).click();
    await expect(page.getByRole("region", { name: "Replies (2)" })).toContainText("Refund done.");
    // Replying does not change the status.
    await expect(page.getByRole("combobox", { name: "Status" })).toContainText("Open");

    await page.reload();
    const items = page.getByRole("region", { name: "Replies (2)" }).getByRole("listitem");
    await expect(items.nth(0)).toContainText("We are looking into it.");
    await expect(items.nth(1)).toContainText("Refund done.");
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
      from: { email: "detail.student@example.com", name: "Detail Student" },
      text: "Where can I download my certificate?",
      category: "GeneralQuestion",
    });
    await signInByApi(context.request, agent);
    await page.goto(`/tickets?subject=${encodeURIComponent(tag)}`);

    await page.getByRole("table", { name: "Tickets" }).getByRole("link", { name: ticket.subject }).click();

    await expect(page).toHaveURL(`/tickets/${ticket.id}`);
    await expect(page.getByRole("heading", { level: 1, name: ticket.subject })).toBeVisible();
    await expect(page.getByText(`Ticket #${ticket.id}`)).toBeVisible();
    await expect(page.getByText("Detail Student")).toBeVisible();
    await expect(page.getByText("<detail.student@example.com>")).toBeVisible();
    // The category the sender chose, and the status of a new ticket.
    await expect(page.getByRole("combobox", { name: "Category" })).toContainText("General question");
    await expect(page.getByRole("combobox", { name: "Status" })).toContainText("Open");
    await expect(page.getByRole("combobox", { name: "Assigned to" })).toContainText("Unassigned");
    await expect(page.getByText("Where can I download my certificate?")).toBeVisible();

    // The page also works on its own (reload / shared link).
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: ticket.subject })).toBeVisible();

    await page.getByRole("link", { name: "Back to tickets" }).click();
    await expect(page).toHaveURL(new RegExp(`/tickets\\?subject=`));
    await expect(page.getByRole("searchbox", { name: "Filter by subject" })).toHaveValue(tag);
  });

  test("an unknown ticket shows Ticket not found", async ({ page, context }) => {
    await signInByApi(context.request, admin);

    await page.goto("/tickets/2000000000");

    await expect(page.getByText("Ticket not found.")).toBeVisible();
  });

  test("logged-out visitors are sent to the login page", async ({ page, request }) => {
    const ticket = await createTicket(request);

    await page.goto(`/tickets/${ticket.id}`);

    await expect(page).toHaveURL("/login");
  });
});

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

    await page.getByRole("navigation").getByRole("link", { name: "Tickets" }).click();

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

  test("admin sees the Tickets link next to Users", async ({ page, context }) => {
    await signInByApi(context.request, admin);
    await page.goto("/");

    const nav = page.getByRole("navigation");
    await expect(nav.getByRole("link", { name: "Tickets" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Users" })).toBeVisible();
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

  test("clicking a column heading sorts the tickets and keeps the sort in the URL", async ({
    page,
    context,
    request,
  }) => {
    const prefix = `sortui ${Date.now()}`;
    await createTicket(request, { subject: `${prefix} b` });
    await createTicket(request, { subject: `${prefix} a` });
    await signInByApi(context.request, admin);
    // Only this test's tickets, so other tests' tickets can't push them off the first page.
    await page.goto(`/tickets?subject=${encodeURIComponent(prefix)}`);
    const table = page.getByRole("table", { name: "Tickets" });
    const subjectHeader = table.getByRole("columnheader", { name: "Subject" });
    // Row positions of our two tickets, read from the table text.
    const positions = async () => {
      const rows = await table.getByRole("row").allTextContents();
      const at = (subject: string) => rows.findIndex((row) => row.includes(subject));
      return [at(`${prefix} a`), at(`${prefix} b`)] as const;
    };
    // Newest first: "b" was created first, so "a" is above it.
    await expect(table.getByRole("row").nth(1)).toContainText(`${prefix} a`);

    await subjectHeader.getByRole("button").click();
    await expect(page).toHaveURL(/sortBy=subject&sortOrder=asc/);
    await expect(subjectHeader).toHaveAttribute("aria-sort", "ascending");
    await expect(table).toHaveAttribute("aria-busy", "false");
    let [a, b]: readonly [number, number] = await positions();
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(b);

    await subjectHeader.getByRole("button").click();
    await expect(page).toHaveURL(/sortBy=subject&sortOrder=desc/);
    await expect(subjectHeader).toHaveAttribute("aria-sort", "descending");
    await expect(table).toHaveAttribute("aria-busy", "false");
    [a, b] = await positions();
    expect(b).toBeGreaterThan(0);
    expect(b).toBeLessThan(a);

    // The sort survives a reload.
    await page.reload();
    await expect(subjectHeader).toHaveAttribute("aria-sort", "descending");
  });

  test("filtering by subject, sender and status narrows the list and survives a reload", async ({
    page,
    context,
    request,
  }) => {
    const tag = `${Date.now()}`;
    const match = await createTicket(request, {
      subject: `Certificate missing ${tag}`,
      from: { email: `ui.${tag}@example.com`, name: `Ui Sender ${tag}` },
    });
    const other = await createTicket(request, { subject: `Certificate question ${tag}` });
    await signInByApi(context.request, admin);
    await page.goto("/tickets");
    const table = page.getByRole("table", { name: "Tickets" });
    const filters = page.getByRole("search", { name: "Filter tickets" });
    await expect(table.getByRole("columnheader", { name: "Sender" })).toBeVisible();
    await expect(table.getByRole("columnheader", { name: "Category" })).toBeVisible();

    await filters.getByRole("searchbox", { name: "Filter by subject" }).fill(tag);
    await expect(page).toHaveURL(new RegExp(`subject=${tag}`));
    await expect(table.getByRole("row")).toHaveCount(3);

    await filters.getByRole("searchbox", { name: "Filter by sender" }).fill(`ui sender ${tag}`);
    await expect(page).toHaveURL(/sender=/);
    await expect(table.getByRole("row")).toHaveCount(2);
    await expect(table.getByRole("row").nth(1)).toContainText(match.subject);
    await expect(table.getByText(other.subject)).toBeHidden();

    // New tickets are Open, so Resolved leaves nothing.
    await filters.getByRole("combobox", { name: "Filter by status" }).click();
    await page.getByRole("option", { name: "Resolved" }).click();
    await expect(page).toHaveURL(/status=Resolved/);
    await expect(page.getByText("No tickets match these filters.")).toBeVisible();

    await filters.getByRole("combobox", { name: "Filter by status" }).click();
    await page.getByRole("option", { name: "Open" }).click();
    await expect(table.getByRole("row").nth(1)).toContainText(match.subject);

    // New tickets have no category yet.
    await filters.getByRole("combobox", { name: "Filter by category" }).click();
    await page.getByRole("option", { name: "Refund request" }).click();
    await expect(page).toHaveURL(/category=RefundRequest/);
    await expect(page.getByText("No tickets match these filters.")).toBeVisible();
    await filters.getByRole("combobox", { name: "Filter by category" }).click();
    await page.getByRole("option", { name: "All categories" }).click();
    await expect(page).not.toHaveURL(/category=/);
    await expect(table.getByRole("row").nth(1)).toContainText(match.subject);
    await expect(table.getByRole("row").nth(1)).toContainText("Uncategorized");

    await page.reload();
    await expect(filters.getByRole("searchbox", { name: "Filter by subject" })).toHaveValue(tag);
    await expect(filters.getByRole("combobox", { name: "Filter by status" })).toContainText("Open");
    await expect(table.getByRole("row")).toHaveCount(2);

    await filters.getByRole("button", { name: "Clear filters" }).click();
    await expect(page).not.toHaveURL(/subject=|sender=|category=|status=/);
    await expect(filters.getByRole("searchbox", { name: "Filter by subject" })).toHaveValue("");
    await expect(table.getByText(other.subject)).toBeVisible();
  });

  test("pages through the tickets with the pagination buttons", async ({
    page,
    context,
    request,
  }) => {
    const tag = `pager ${Date.now()}`;
    const first = await createTicket(request, { subject: `${tag} one` });
    await createTicket(request, { subject: `${tag} two` });
    const third = await createTicket(request, { subject: `${tag} three` });
    await signInByApi(context.request, admin);
    // Two per page (any size from 1 to 100 works in the URL), so three tickets make two pages.
    await page.goto(`/tickets?subject=${encodeURIComponent(tag)}&pageSize=2`);
    const table = page.getByRole("table", { name: "Tickets" });
    const pager = page.getByRole("navigation", { name: "Pagination" });

    await expect(pager.getByText("Showing 1–2 of 3")).toBeVisible();
    await expect(pager.getByText("Page 1 of 2")).toBeVisible();
    await expect(table.getByRole("row").nth(1)).toContainText(third.subject);
    await expect(pager.getByRole("button", { name: "Previous page" })).toBeDisabled();

    await pager.getByRole("button", { name: "Next page" }).click();

    await expect(page).toHaveURL(/page=2/);
    await expect(pager.getByText("Showing 3–3 of 3")).toBeVisible();
    await expect(table.getByRole("row")).toHaveCount(2);
    await expect(table.getByRole("row").nth(1)).toContainText(first.subject);
    await expect(pager.getByRole("button", { name: "Next page" })).toBeDisabled();

    // Reloading keeps the page.
    await page.reload();
    await expect(pager.getByText("Page 2 of 2")).toBeVisible();

    // Sorting starts again at page 1.
    await table.getByRole("columnheader", { name: "Subject" }).getByRole("button").click();
    await expect(page).not.toHaveURL(/[?&]page=/);
    await expect(pager.getByText("Page 1 of 2")).toBeVisible();

    // Choosing 10 rows per page shows all three on one page.
    await pager.getByRole("combobox", { name: "Rows per page" }).click();
    await page.getByRole("option", { name: "10" }).click();
    await expect(page).toHaveURL(/pageSize=10/);
    await expect(pager.getByText("Page 1 of 1")).toBeVisible();
    await expect(table.getByRole("row")).toHaveCount(4);
  });

  test("logged-out visitors are sent to the login page", async ({ page }) => {
    await page.goto("/tickets");

    await expect(page).toHaveURL("/login");
  });
});
