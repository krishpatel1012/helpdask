import type { APIRequestContext } from "@playwright/test";
import { createUser, signInByApi, type TestUser } from "./helpers/auth";
import { createTicket } from "./helpers/inbound-email";
import { expect, test } from "./helpers/test";

const NOTIFICATION_KEYS = ["actor", "createdAt", "id", "readAt", "ticket", "type"];

async function signedIn(newApi: () => Promise<APIRequestContext>, user: TestUser) {
  const api = await newApi();
  await signInByApi(api, user);
  return api;
}

async function notificationsOf(api: APIRequestContext) {
  const response = await api.get("/api/notifications");
  expect(response.status()).toBe(200);
  return (await response.json()) as {
    notifications: { id: number; readAt: string | null; ticket: { id: number } }[];
    unreadCount: number;
  };
}

test.describe("Notifications", () => {
  test("assigning a ticket to someone else notifies them, with only whitelisted fields", async ({
    request,
    adminApi,
    newApi,
    agent,
  }) => {
    const created = await createTicket(request, { subject: "Refund for course" });
    const { user: adminUser } = await (await adminApi.get("/api/me")).json();

    await adminApi.patch(`/api/tickets/${created.id}`, { data: { assignedToId: agent.id } });
    // Assigning it again to the same agent changes nothing, so no second notification.
    await adminApi.patch(`/api/tickets/${created.id}`, { data: { assignedToId: agent.id } });

    const agentApi = await signedIn(newApi, agent);
    const response = await agentApi.get("/api/notifications");
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(["notifications", "unreadCount"]);
    expect(body.unreadCount).toBe(1);
    expect(body.notifications).toHaveLength(1);
    const [notification] = body.notifications;
    expect(Object.keys(notification).sort()).toEqual(NOTIFICATION_KEYS);
    expect(notification).toMatchObject({
      type: "TicketAssigned",
      readAt: null,
      ticket: { id: created.id, subject: "Refund for course" },
      actor: { id: adminUser.id, name: adminUser.name },
    });
    expect(Object.keys(notification.ticket).sort()).toEqual(["id", "subject"]);
    expect(Object.keys(notification.actor).sort()).toEqual(["id", "name"]);
  });

  test("assigning a ticket to yourself or unassigning it notifies nobody", async ({
    request,
    newApi,
    agent,
  }) => {
    const created = await createTicket(request);
    const agentApi = await signedIn(newApi, agent);

    await agentApi.patch(`/api/tickets/${created.id}`, { data: { assignedToId: agent.id } });
    await agentApi.patch(`/api/tickets/${created.id}`, { data: { assignedToId: null } });

    expect(await notificationsOf(agentApi)).toEqual({ notifications: [], unreadCount: 0 });
  });

  test("reassigning or unassigning a ticket removes the previous assignee's notification", async ({
    request,
    adminApi,
    newApi,
    agent,
  }) => {
    const other = await createUser(adminApi);
    const created = await createTicket(request);
    const agentApi = await signedIn(newApi, agent);
    const otherApi = await signedIn(newApi, other);

    await adminApi.patch(`/api/tickets/${created.id}`, { data: { assignedToId: agent.id } });
    expect((await notificationsOf(agentApi)).unreadCount).toBe(1);

    await adminApi.patch(`/api/tickets/${created.id}`, { data: { assignedToId: other.id } });
    expect(await notificationsOf(agentApi)).toEqual({ notifications: [], unreadCount: 0 });
    const otherNotifications = await notificationsOf(otherApi);
    expect(otherNotifications.unreadCount).toBe(1);
    expect(otherNotifications.notifications[0]!.ticket.id).toBe(created.id);

    // Read ones go too, and unassigning counts as well.
    await otherApi.post("/api/notifications/read-all");
    await adminApi.patch(`/api/tickets/${created.id}`, { data: { assignedToId: null } });
    expect(await notificationsOf(otherApi)).toEqual({ notifications: [], unreadCount: 0 });
  });

  test("two assignments of one ticket at the same moment leave one notification, for the final assignee", async ({
    request,
    adminApi,
    newApi,
    agent,
  }) => {
    const other = await createUser(adminApi);
    const agentApi = await signedIn(newApi, agent);
    const otherApi = await signedIn(newApi, other);

    for (let attempt = 0; attempt < 5; attempt++) {
      const created = await createTicket(request);
      const answers = await Promise.all([
        adminApi.patch(`/api/tickets/${created.id}`, { data: { assignedToId: agent.id } }),
        adminApi.patch(`/api/tickets/${created.id}`, { data: { assignedToId: other.id } }),
      ]);
      expect(answers.map((answer) => answer.status())).toEqual([200, 200]);

      const saved = await (await adminApi.get(`/api/tickets/${created.id}`)).json();
      const forTicket = async (api: APIRequestContext) =>
        (await notificationsOf(api)).notifications.filter((n) => n.ticket.id === created.id).length;
      const winner = saved.ticket.assignedTo.id === agent.id ? agentApi : otherApi;
      const loser = winner === agentApi ? otherApi : agentApi;
      expect(await forTicket(winner)).toBe(1);
      expect(await forTicket(loser)).toBe(0);
    }
  });

  test("marks one or all as read, only your own", async ({ request, adminApi, newApi, agent }) => {
    const first = await createTicket(request);
    const second = await createTicket(request);
    await adminApi.patch(`/api/tickets/${first.id}`, { data: { assignedToId: agent.id } });
    await adminApi.patch(`/api/tickets/${second.id}`, { data: { assignedToId: agent.id } });
    const agentApi = await signedIn(newApi, agent);
    const { notifications } = await notificationsOf(agentApi);
    const firstId = notifications.find((n) => n.ticket.id === first.id)!.id;

    // Someone else's notification is not found.
    const other = await adminApi.post(`/api/notifications/${firstId}/read`);
    expect(other.status()).toBe(404);
    expect(await other.json()).toEqual({ error: "Notification not found." });
    expect((await adminApi.post("/api/notifications/abc/read")).status()).toBe(404);

    expect((await agentApi.post(`/api/notifications/${firstId}/read`)).status()).toBe(204);
    const afterOne = await notificationsOf(agentApi);
    expect(afterOne.unreadCount).toBe(1);
    const readAt = afterOne.notifications.find((n) => n.id === firstId)!.readAt;
    expect(readAt).not.toBeNull();

    expect((await agentApi.post("/api/notifications/read-all")).status()).toBe(204);
    const afterAll = await notificationsOf(agentApi);
    expect(afterAll.unreadCount).toBe(0);
    // Read-all keeps the first readAt of one already read.
    expect(afterAll.notifications.find((n) => n.id === firstId)!.readAt).toBe(readAt);
  });

  test("logged-out visitors get 401", async ({ request }) => {
    expect((await request.get("/api/notifications")).status()).toBe(401);
    expect((await request.post("/api/notifications/read-all")).status()).toBe(401);
    expect((await request.post("/api/notifications/1/read")).status()).toBe(401);
  });

  test("an agent opens a notification from the bell and it stays read", async ({
    page,
    request,
    adminApi,
    agent,
  }) => {
    const created = await createTicket(request, { subject: "Certificate not issued" });
    await adminApi.patch(`/api/tickets/${created.id}`, { data: { assignedToId: agent.id } });
    await signInByApi(page.context().request, agent);
    await page.goto("/");

    await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
    await page.getByRole("button", { name: new RegExp(`#${created.id} Certificate not issued`) }).click();

    await expect(page).toHaveURL(`/tickets/${created.id}`);
    await expect(page.getByRole("heading", { name: "Certificate not issued" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
  });
});
