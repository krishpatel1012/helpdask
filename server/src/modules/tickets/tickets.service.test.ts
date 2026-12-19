import { beforeEach, describe, expect, mock, test } from "bun:test";

// The database is faked: no database needed. Mocks first, then import the code under test.
const findUnique = mock();
const update = mock();
const findMany = mock(async () => []);
const count = mock(async () => 0);
const tx = { $queryRaw: mock(async () => []), ticket: { findUnique, update } };
mock.module("../../lib/db", () => ({
  prisma: {
    ticket: { findMany, count },
    $transaction: (work: Promise<unknown>[] | ((client: typeof tx) => Promise<unknown>)) =>
      typeof work === "function" ? work(tx) : Promise.all(work),
  },
}));

const { listTicketsQuerySchema } = await import("./tickets.schema");
const { listTickets, restoreTicket, TicketNotFoundError, updateTicket } = await import(
  "./tickets.service"
);

beforeEach(() => {
  findUnique.mockReset();
  update.mockReset();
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
    findUnique.mockResolvedValue({ resolvedAt, assignedToId: "u-asha" });
    await updateTicket(7, { status }, "admin-id");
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
