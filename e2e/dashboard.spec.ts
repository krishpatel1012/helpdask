// Dashboard numbers: GET /api/dashboard against the real database.
import { signInByApi } from "./helpers/auth";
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
