import { beforeEach, describe, expect, mock, test } from "bun:test";

// The database is faked: no database needed. Mocks first, then import the code under test.
const count = mock();
const queryRaw = mock();
const findMany = mock();
const $transaction = mock((queries: Promise<unknown>[]) => Promise.all(queries));
mock.module("../../lib/db", () => ({
  prisma: { ticket: { count }, user: { findMany }, $queryRaw: queryRaw, $transaction },
}));

const { getDashboardStats, getTeamWorkload } = await import("./dashboard.service");

const perDay = [
  { date: "2026-12-15", count: 0 },
  { date: "2026-12-16", count: 4 },
];

// count() answers, in the order the service asks: total, open, resolved by the AI agent,
// open and assigned to the logged-in user.
function counts(total: number, open: number, byAi: number, mine = 0) {
  count
    .mockResolvedValueOnce(total)
    .mockResolvedValueOnce(open)
    .mockResolvedValueOnce(byAi)
    .mockResolvedValueOnce(mine);
}

// $queryRaw answers, in order: the average resolution time, then the tickets per day.
function raw(seconds: number | null, days = perDay) {
  queryRaw.mockResolvedValueOnce([{ seconds }]).mockResolvedValueOnce(days);
}

// The SQL text and the values of the $queryRaw call number `n`.
function rawCall(n: number) {
  const [strings, ...values] = queryRaw.mock.calls[n]!;
  return { sql: (strings as string[]).join("?"), values };
}

beforeEach(() => {
  count.mockReset();
  queryRaw.mockReset();
  findMany.mockReset();
});

describe("getDashboardStats", () => {
  test("counts all tickets, open ones, those the AI agent resolved, mine, and tickets per day", async () => {
    counts(30, 12, 7, 3);
    raw(7265.6);

    expect(await getDashboardStats({ timeZone: "Asia/Kolkata" }, "user-1")).toEqual({
      totalTickets: 30,
      openTickets: 12,
      myOpenTickets: 3,
      resolvedByAi: 7,
      resolvedByAiPercent: 23.3,
      averageResolutionSeconds: 7266,
      ticketsPerDay: perDay,
    });
    expect(count.mock.calls).toEqual([
      [{ where: { deletedAt: null } }],
      [{ where: { deletedAt: null, status: "Open" } }],
      [{ where: { deletedAt: null, status: { in: ["Resolved", "Closed"] }, resolvedById: "ai-agent" } }],
      [{ where: { deletedAt: null, status: "Open", assignedToId: "user-1" } }],
    ]);
  });

  test("groups the last 30 days by day in the viewer's time zone, sent as a parameter", async () => {
    counts(1, 1, 0);
    raw(null);

    await getDashboardStats({ timeZone: "Asia/Kolkata" }, "user-1");

    const { sql, values } = rawCall(1);
    expect(sql).toContain("generate_series");
    expect(sql).toContain("LEFT JOIN");
    // The time zone is a bound value, never pasted into the SQL text.
    expect(sql).not.toContain("Asia/Kolkata");
    expect(values).toContain("Asia/Kolkata");
    expect(values).toContain(29);
  });

  test("leaves deleted tickets out of the average and the tickets per day", async () => {
    counts(1, 1, 0);
    raw(null);

    await getDashboardStats({ timeZone: "UTC" }, "user-1");

    expect(rawCall(0).sql).toContain('"deletedAt" IS NULL');
    // In the join, not a WHERE: days without tickets must keep their row.
    expect(rawCall(1).sql).toMatch(/LEFT JOIN[\s\S]*AND t\."deletedAt" IS NULL\s+GROUP BY/);
  });

  test("reports 0 % and no average when there are no tickets", async () => {
    counts(0, 0, 0);
    raw(null);

    expect(await getDashboardStats({ timeZone: "UTC" }, "user-1")).toMatchObject({
      totalTickets: 0,
      resolvedByAiPercent: 0,
      averageResolutionSeconds: null,
    });
  });
});

describe("getTeamWorkload", () => {
  // $queryRaw answers, in order: the open tickets per assignee, then the tickets resolved this
  // week per person who resolved them.
  function workload(open: [string | null, number][], resolved: [string | null, number][]) {
    for (const rows of [open, resolved]) {
      queryRaw.mockResolvedValueOnce(rows.map(([userId, count]) => ({ userId, count })));
    }
  }

  test("gives each user their counts, most open tickets first, then by name", async () => {
    findMany.mockResolvedValue([
      { id: "u-zoe", name: "Zoe" },
      { id: "u-ben", name: "Ben" },
      { id: "u-asha", name: "Asha" },
      { id: "u-new", name: "New agent" },
    ]);
    // Zoe resolved tickets assigned to others. The AI agent has counts too, but is not a user here;
    // null in the second list: resolved before the app saved by whom.
    workload(
      [["u-asha", 2], ["u-ben", 7], ["u-zoe", 2], ["ai-agent", 1], [null, 4]],
      [["u-asha", 1], ["u-zoe", 5], ["ai-agent", 9], [null, 3]],
    );

    expect(await getTeamWorkload({ timeZone: "UTC" })).toEqual({
      agents: [
        { id: "u-ben", name: "Ben", openTickets: 7, resolvedThisWeek: 0 },
        { id: "u-asha", name: "Asha", openTickets: 2, resolvedThisWeek: 1 },
        { id: "u-zoe", name: "Zoe", openTickets: 2, resolvedThisWeek: 5 },
        { id: "u-new", name: "New agent", openTickets: 0, resolvedThisWeek: 0 },
      ],
      unassignedOpen: 4,
    });
    // Grouped queries for all of them, not one per user.
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  test("asks for id and name of admins and agents only, not deleted ones or the AI agent", async () => {
    findMany.mockResolvedValue([]);
    workload([], []);

    expect(await getTeamWorkload({ timeZone: "UTC" })).toEqual({ agents: [], unassignedOpen: 0 });
    expect(findMany).toHaveBeenCalledWith({
      where: { id: { not: "ai-agent" }, deletedAt: null, role: { in: ["admin", "agent"] } },
      select: { id: true, name: true },
    });
  });

  test("open counts by assignee, resolved by who resolved it since Monday in the viewer's time zone", async () => {
    findMany.mockResolvedValue([]);
    workload([], []);

    await getTeamWorkload({ timeZone: "Asia/Kolkata" });

    const flat = (n: number) => rawCall(n).sql.replace(/\s+/g, " ");
    // Deleted tickets count in neither.
    expect(flat(0)).toContain(
      `WHERE "deletedAt" IS NULL AND "status" = 'Open' GROUP BY "assignedToId"`,
    );
    // Local Monday 00:00 (date_trunc's week starts on Monday), turned back into UTC.
    expect(flat(1)).toContain(
      `WHERE "deletedAt" IS NULL AND "status" IN ('Resolved', 'Closed') AND "resolvedAt" >= ( date_trunc('week', now() AT TIME ZONE ?) AT TIME ZONE ? ) AT TIME ZONE 'UTC' GROUP BY "resolvedById"`,
    );
    // The time zone is a bound value, never pasted into the SQL text.
    expect(rawCall(1).values).toEqual(["Asia/Kolkata", "Asia/Kolkata"]);
  });
});
