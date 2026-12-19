import { beforeEach, describe, expect, mock, test } from "bun:test";

// The database is faked: no database needed. Mocks first, then import the code under test.
const findUnique = mock();
const update = mock();
const tx = { $queryRaw: mock(async () => []), ticket: { findUnique, update } };
mock.module("../../lib/db", () => ({
  prisma: { $transaction: (run: (client: typeof tx) => Promise<unknown>) => run(tx) },
}));

const { restoreTicket, TicketNotFoundError } = await import("./tickets.service");

beforeEach(() => {
  findUnique.mockReset();
  update.mockReset();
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
