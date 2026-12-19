// Dashboard numbers: GET /api/dashboard against the real database.
import { admin, signInByApi } from "./helpers/auth";
import { createTicket } from "./helpers/inbound-email";
import { expect, test } from "./helpers/test";

test.describe("GET /api/dashboard", () => {
  test("returns the ticket numbers, and they follow ticket changes", async ({
    request,
    adminApi,
  }) => {
    const stats = async () => {
      const response = await adminApi.get("/api/dashboard");
      expect(response.status()).toBe(200);
      return response.json();
    };

    const before = await stats();
    // Fails when a new field is exposed, so that it gets reviewed.
    expect(Object.keys(before).sort()).toEqual([
      "averageResolutionSeconds",
      "myOpenTickets",
      "openTickets",
      "resolvedByAi",
      "resolvedByAiPercent",
      "ticketsPerDay",
      "totalTickets",
    ]);
    // 30 days, oldest first, each { date: "YYYY-MM-DD", count }.
    expect(before.ticketsPerDay).toHaveLength(30);
    for (const day of before.ticketsPerDay) {
      expect(Object.keys(day).sort()).toEqual(["count", "date"]);
      expect(day.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }

    const created = await createTicket(request);
    const added = await stats();
    expect(added.totalTickets).toBe(before.totalTickets + 1);
    expect(added.openTickets).toBe(before.openTickets + 1);
    // The new ticket counts on today, the last day of the chart (UTC by default, like the server).
    expect(added.ticketsPerDay.at(-1).count).toBe(before.ticketsPerDay.at(-1).count + 1);

    // Resolving it records when, so there is an average resolution time.
    const resolved = await adminApi.patch(`/api/tickets/${created.id}`, {
      data: { status: "Resolved" },
    });
    expect(resolved.status()).toBe(200);
    const after = await stats();
    expect(after.totalTickets).toBe(added.totalTickets);
    expect(after.openTickets).toBe(before.openTickets);
    expect(after.averageResolutionSeconds).toEqual(expect.any(Number));
    // Resolved by an agent, not the AI agent (auto-resolve is off in e2e runs).
    expect(after.resolvedByAi).toBe(before.resolvedByAi);

    // Deleting it takes it out of every number.
    expect((await adminApi.delete(`/api/tickets/${created.id}`)).status()).toBe(204);
    const deleted = await stats();
    expect(deleted.totalTickets).toBe(before.totalTickets);
    expect(deleted.averageResolutionSeconds).toBe(before.averageResolutionSeconds);
    expect(deleted.ticketsPerDay).toEqual(before.ticketsPerDay);
  });

  test("counts days in the time zone it is given, and rejects an unknown one", async ({
    adminApi,
  }) => {
    const kolkata = await adminApi.get("/api/dashboard?timeZone=Asia/Kolkata");
    expect(kolkata.status()).toBe(200);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    expect((await kolkata.json()).ticketsPerDay.at(-1).date).toBe(today);

    const unknown = await adminApi.get("/api/dashboard?timeZone=Mars/Olympus");
    expect(unknown.status()).toBe(400);
    expect(await unknown.json()).toEqual({
      error: "Invalid input",
      fields: { timeZone: "Unknown time zone." },
    });
  });

  test("agents can see it; logged-out visitors get 401", async ({ request, newApi, agent }) => {
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);

    expect((await agentApi.get("/api/dashboard")).status()).toBe(200);
    expect((await request.get("/api/dashboard")).status()).toBe(401);
  });
});

test.describe("team workload", () => {
  test("counts open tickets by assignee and resolved ones by who resolved them", async ({
    request,
    adminApi,
    newApi,
    agent,
  }) => {
    const adminId = (await (await adminApi.get("/api/me")).json()).user.id;
    const workload = async () => {
      const response = await adminApi.get("/api/dashboard/workload?timeZone=Asia/Kolkata");
      expect(response.status()).toBe(200);
      const data = await response.json();
      const { openTickets, resolvedThisWeek } = data.agents.find(
        ({ id }: { id: string }) => id === agent.id,
      );
      const byAdmin = data.agents.find(({ id }: { id: string }) => id === adminId).resolvedThisWeek;
      return { data, openTickets, resolvedThisWeek, byAdmin, unassignedOpen: data.unassignedOpen };
    };

    const before = await workload();
    // Fails when a new field is exposed, so that it gets reviewed.
    expect(Object.keys(before.data).sort()).toEqual(["agents", "unassignedOpen"]);
    for (const row of before.data.agents) {
      expect(Object.keys(row).sort()).toEqual(["id", "name", "openTickets", "resolvedThisWeek"]);
      expect(row.id).not.toBe("ai-agent");
    }
    expect(before).toMatchObject({ openTickets: 0, resolvedThisWeek: 0 });

    const { id } = await createTicket(request);
    const { id: second } = await createTicket(request);
    expect((await workload()).unassignedOpen).toBe(before.unassignedOpen + 2);
    const change = (ticket: number, data: object) =>
      adminApi.patch(`/api/tickets/${ticket}`, { data });
    await change(id, { assignedToId: agent.id });
    await change(second, { assignedToId: agent.id });
    expect(await workload()).toMatchObject({
      openTickets: 2,
      resolvedThisWeek: 0,
      unassignedOpen: before.unassignedOpen,
    });

    // The admin resolves the agent's ticket: it counts for the admin.
    await change(id, { status: "Resolved" });
    expect(await workload()).toMatchObject({
      openTickets: 1,
      resolvedThisWeek: 0,
      byAdmin: before.byAdmin + 1,
    });

    // The agent resolves the other one; the admin closing it later doesn't take it over.
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);
    await agentApi.patch(`/api/tickets/${second}`, { data: { status: "Resolved" } });
    await change(second, { status: "Closed" });
    expect(await workload()).toMatchObject({
      openTickets: 0,
      resolvedThisWeek: 1,
      byAdmin: before.byAdmin + 1,
    });

    // Deleted tickets count nowhere.
    await adminApi.delete(`/api/tickets/${id}`);
    await adminApi.delete(`/api/tickets/${second}`);
    expect(await workload()).toMatchObject({
      openTickets: 0,
      resolvedThisWeek: 0,
      byAdmin: before.byAdmin,
    });

    // A deleted agent leaves the list.
    await adminApi.delete(`/api/users/${agent.id}`);
    const after = await (await adminApi.get("/api/dashboard/workload")).json();
    expect(after.agents.map((row: { id: string }) => row.id)).not.toContain(agent.id);
  });

  test("agents get 403, logged-out visitors 401, an unknown time zone 400", async ({
    request,
    newApi,
    agent,
    adminApi,
  }) => {
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);

    expect((await agentApi.get("/api/dashboard/workload")).status()).toBe(403);
    expect((await request.get("/api/dashboard/workload")).status()).toBe(401);
    const unknown = await adminApi.get("/api/dashboard/workload?timeZone=Mars/Olympus");
    expect(unknown.status()).toBe(400);
  });

  test("an admin clicks an agent on the home page and sees only that agent's tickets", async ({
    page,
    context,
    request,
    adminApi,
    agent,
  }) => {
    const theirs = await createTicket(request, { subject: `Workload theirs ${Date.now()}` });
    const other = await createTicket(request, { subject: `Workload other ${Date.now()}` });
    await adminApi.patch(`/api/tickets/${theirs.id}`, { data: { assignedToId: agent.id } });

    await signInByApi(context.request, admin);
    await page.goto("/");
    await page
      .getByRole("table", { name: "Team workload" })
      .getByRole("row")
      .filter({ has: page.locator(`a[href="/tickets?assignee=${agent.id}"]`) })
      .getByRole("link", { name: agent.name, exact: true })
      .click();

    await expect(page).toHaveURL(`/tickets?assignee=${agent.id}`);
    const onlyTheirs = async () => {
      await expect(page.getByRole("link", { name: theirs.subject })).toBeVisible();
      await expect(page.getByRole("link", { name: other.subject })).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: `Remove filter: Assigned to: ${agent.name}` }),
      ).toBeVisible();
    };
    await onlyTheirs();
    await page.reload();
    await onlyTheirs();
  });
});
