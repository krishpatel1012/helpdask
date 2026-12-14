// Ticket list: GET /api/tickets and the Tickets page. Tickets come in through the
// inbound email webhook, like real support emails.
import { admin, signInByApi } from "./helpers/auth";
import { createTicket } from "./helpers/inbound-email";
import { expect, test } from "./helpers/test";

test.describe("GET /api/tickets", () => {
  test("returns tickets newest first", async ({ request, adminApi }) => {
    const first = await createTicket(request, { subject: "First email" });
    const second = await createTicket(request, { subject: "Second email" });
    const third = await createTicket(request, { subject: "Third email" });

    const response = await adminApi.get("/api/tickets");

    expect(response.status()).toBe(200);
    const { tickets, ...rest } = await response.json();
    expect(rest).toEqual({});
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

    const asc = await adminApi.get("/api/tickets?sortBy=subject&sortOrder=asc");
    expect(asc.status()).toBe(200);
    expect(ours((await asc.json()).tickets)).toEqual([a.id, b.id, c.id]);

    const desc = await adminApi.get("/api/tickets?sortBy=subject&sortOrder=desc");
    expect(ours((await desc.json()).tickets)).toEqual([c.id, b.id, a.id]);
  });

  test("sorts oldest first and by id", async ({ request, adminApi }) => {
    await createTicket(request);
    await createTicket(request);

    const byDate = (await (await adminApi.get("/api/tickets?sortBy=createdAt&sortOrder=asc")).json())
      .tickets as { createdAt: string }[];
    const times = byDate.map((t) => new Date(t.createdAt).getTime());
    expect(times).toEqual([...times].sort((x, y) => x - y));

    const byId = (await (await adminApi.get("/api/tickets?sortBy=id&sortOrder=asc")).json())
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

  test("a logged-out visitor gets 401", async ({ request }) => {
    const response = await request.get("/api/tickets");

    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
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
    await page.goto("/tickets");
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

  test("logged-out visitors are sent to the login page", async ({ page }) => {
    await page.goto("/tickets");

    await expect(page).toHaveURL("/login");
  });
});
