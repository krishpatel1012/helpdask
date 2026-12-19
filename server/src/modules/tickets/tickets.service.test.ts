import { beforeEach, describe, expect, mock, test } from "bun:test";

// The database is faked: no database needed. Mocks first, then import the code under test.
const findUnique = mock();
const update = mock();
const findMany = mock(async () => []);
const count = mock(async () => 0);
const findUser = mock();
const createNotification = mock();
const deleteNotifications = mock();
const tx = {
  $queryRaw: mock(async () => []),
  ticket: { findUnique, update },
  user: { findFirst: findUser },
  notification: { create: createNotification, deleteMany: deleteNotifications },
};
mock.module("../../lib/db", () => ({
  prisma: {
    ticket: { findMany, count },
    $transaction: (work: Promise<unknown>[] | ((client: typeof tx) => Promise<unknown>)) =>
      typeof work === "function" ? work(tx) : Promise.all(work),
  },
}));

const { listTicketsQuerySchema } = await import("./tickets.schema");
const {
  AssigneeNotFoundError,
  AssignmentLockedError,
  listTickets,
  restoreTicket,
  TicketNotFoundError,
  updateTicket,
} = await import("./tickets.service");

const admin = { id: "admin-id", role: "admin" };
const agent = { id: "agent-id", role: "agent" };

beforeEach(() => {
  findUnique.mockReset();
  update.mockReset();
  findUser.mockReset();
  findUser.mockResolvedValue({ id: "u-ben" });
  createNotification.mockClear();
  deleteNotifications.mockClear();
  findMany.mockClear();
  count.mockClear();
});

// What restoring a ticket with this status and assignee changes.
async function changes(status: string, assignedToId: string | null) {
  findUnique.mockResolvedValue({ status, assignedToId });
  await restoreTicket(7);
  return update.mock.calls[0]![0].data;
}

describe("restoreTicket", () => {
  test("keeps the status and assignee of a finished ticket", async () => {
    expect(await changes("Closed", "ai-agent")).toEqual({
      deletedAt: null,
      status: undefined,
      assignedToId: undefined,
    });
  });

  test.each(["New", "Processing"])("opens a %s ticket and takes the AI agent off it", async (status) => {
    expect(await changes(status, "ai-agent")).toEqual({
      deletedAt: null,
      status: "Open",
      assignedToId: null,
    });
  });

  test("keeps an agent assigned to an unfinished ticket", async () => {
    expect((await changes("Processing", "user-1")).assignedToId).toBeUndefined();
  });

  test("throws for an unknown ticket or one that is not deleted", async () => {
    findUnique.mockResolvedValue(null);
    expect(restoreTicket(7)).rejects.toBeInstanceOf(TicketNotFoundError);
    expect(findUnique.mock.calls[0]![0].where).toEqual({ id: 7, deletedAt: { not: null } });
    expect(update).not.toHaveBeenCalled();
  });
});

describe("listTickets: assignee", () => {
  // The filter sent to the database for these query params.
  async function whereFor(query: Record<string, string>) {
    await listTickets(listTicketsQuerySchema.parse(query), "me-id");
    const [[args]] = count.mock.calls as unknown as [[{ where: Record<string, unknown> }]];
    return args.where;
  }

  test("none lists the unassigned tickets", async () => {
    expect((await whereFor({ assignee: "none" })).AND).toEqual([{ assignedToId: null }]);
  });

  test("an id lists that user's tickets, never deleted ones", async () => {
    expect(await whereFor({ assignee: "u-asha" })).toMatchObject({
      deletedAt: null,
      AND: [{ assignedToId: "u-asha" }],
    });
  });

  test("without it nothing is added, and assignedTo=me still lists my own", async () => {
    const where = await whereFor({ assignedTo: "me" });
    expect(where.assignedToId).toBe("me-id");
    expect(where.AND).toEqual([]);
  });

  test("resolvedBy=ai goes by who resolved the ticket, so it combines with any assignee", async () => {
    expect((await whereFor({ resolvedBy: "ai", assignee: "u-asha" })).AND).toEqual([
      { status: { in: ["Resolved", "Closed"] }, resolvedById: "ai-agent" },
      { assignedToId: "u-asha" },
    ]);
  });

  test("together with assignedTo=me both must match", async () => {
    const where = await whereFor({ assignedTo: "me", assignee: "u-asha" });
    expect(where.assignedToId).toBe("me-id");
    expect(where.AND).toEqual([{ assignedToId: "u-asha" }]);
  });
});

describe("updateTicket: who resolved it", () => {
  // What "admin-id" setting this status saves on a ticket assigned to Asha.
  async function saved(status: "Open" | "Resolved" | "Closed", resolvedAt: Date | null) {
    findUnique.mockResolvedValue({ status: "Open", resolvedAt, assignedToId: "u-asha" });
    await updateTicket(7, { status }, admin);
    return update.mock.calls[0]![0].data;
  }

  test.each(["Resolved", "Closed"] as const)("%s: the logged-in user, not the assignee", async (status) => {
    expect(await saved(status, null)).toMatchObject({
      resolvedAt: expect.any(Date),
      resolvedById: "admin-id",
    });
  });

  test("closing a resolved ticket keeps who resolved it", async () => {
    const data = await saved("Closed", new Date());
    expect(data).not.toHaveProperty("resolvedAt");
    expect(data).not.toHaveProperty("resolvedById");
  });

  test("opening it again clears it", async () => {
    expect(await saved("Open", new Date())).toMatchObject({ resolvedAt: null, resolvedById: null });
  });
});

describe("updateTicket: assignee of a finished ticket", () => {
  // A ticket with this status, assigned to Asha (or `assignedToId`).
  function ticketIs(status: string, assignedToId: string | null = "u-asha") {
    const resolvedAt = status === "Open" ? null : new Date();
    findUnique.mockResolvedValue({ status, resolvedAt, assignedToId });
  }

  async function expectRefused(change: Parameters<typeof updateTicket>[1], actor = agent) {
    await expect(updateTicket(7, change, actor)).rejects.toBeInstanceOf(AssignmentLockedError);
    expect(update).not.toHaveBeenCalled();
    expectNoNotificationChange();
  }

  function expectNoNotificationChange() {
    expect(createNotification).not.toHaveBeenCalled();
    expect(deleteNotifications).not.toHaveBeenCalled();
  }

  test.each(["Resolved", "Closed"])("assigning a %s ticket is refused", async (status) => {
    ticketIs(status);
    await expectRefused({ assignedToId: "u-ben" });
  });

  test("unassigning a Closed ticket is refused", async () => {
    ticketIs("Closed");
    await expectRefused({ assignedToId: null });
  });

  test("assigning a Closed ticket that has no assignee is refused", async () => {
    ticketIs("Closed", null);
    await expectRefused({ assignedToId: "u-ben" });
  });

  test.each([agent, admin])("closing and reassigning in one request is refused: $role", async (actor) => {
    ticketIs("Open");
    await expectRefused({ status: "Closed", assignedToId: "u-ben" }, actor);
  });

  test.each(["Resolved", "Closed"])("an admin assigning a %s ticket reopens it", async (status) => {
    ticketIs(status);
    await updateTicket(7, { assignedToId: "u-ben" }, admin);

    expect(update.mock.calls[0]![0].data).toMatchObject({
      status: "Open",
      assignedToId: "u-ben",
      resolvedAt: null,
      resolvedById: null,
    });
    expect(createNotification.mock.calls[0]![0].data).toMatchObject({ userId: "u-ben", ticketId: 7 });
  });

  test("an admin can't unassign a Closed ticket either", async () => {
    ticketIs("Closed");
    await expectRefused({ assignedToId: null }, admin);
  });

  test("an admin assigning a Closed ticket to an unknown agent changes nothing", async () => {
    ticketIs("Closed");
    findUser.mockResolvedValue(null);
    await expect(updateTicket(7, { assignedToId: "nobody" }, admin)).rejects.toBeInstanceOf(
      AssigneeNotFoundError,
    );
    expect(update).not.toHaveBeenCalled();
    expectNoNotificationChange();
  });

  test("an admin sending the current assignee doesn't reopen the ticket", async () => {
    ticketIs("Closed");
    await updateTicket(7, { assignedToId: "u-asha" }, admin);

    expect(update.mock.calls[0]![0].data.status).toBeUndefined();
    expect(update.mock.calls[0]![0].data).not.toHaveProperty("resolvedAt");
    expectNoNotificationChange();
  });

  test("reopening and reassigning in one request works, and notifies the new assignee", async () => {
    ticketIs("Closed");
    await updateTicket(7, { status: "Open", assignedToId: "u-ben" }, agent);

    expect(update.mock.calls[0]![0].data).toMatchObject({ status: "Open", assignedToId: "u-ben" });
    expect(deleteNotifications).toHaveBeenCalledTimes(1);
    expect(createNotification.mock.calls[0]![0].data).toMatchObject({ userId: "u-ben", ticketId: 7 });
  });

  // The AI agent too, although nobody can assign a ticket to it by hand.
  test.each(["u-asha", "ai-agent", null])("sending the current assignee (%p) works", async (current) => {
    ticketIs("Closed", current);
    findUser.mockResolvedValue(null);
    await updateTicket(7, { assignedToId: current }, agent);

    expect(update).toHaveBeenCalledTimes(1);
    expectNoNotificationChange();
  });

  test("an Open ticket still can't go to an unknown agent", async () => {
    ticketIs("Open");
    findUser.mockResolvedValue(null);
    await expect(
      updateTicket(7, { assignedToId: "nobody" }, agent),
    ).rejects.toBeInstanceOf(AssigneeNotFoundError);
    expect(update).not.toHaveBeenCalled();
  });
});
