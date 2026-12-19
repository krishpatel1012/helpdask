import { beforeEach, describe, expect, mock, test } from "bun:test";

// The database is faked: no database needed. Mocks first, then import the code under test.
const count = mock();
const queryRaw = mock();
const $transaction = mock((queries: Promise<unknown>[]) => Promise.all(queries));
mock.module("../../lib/db", () => ({
  prisma: { ticket: { count }, $queryRaw: queryRaw, $transaction },
}));

const { getDashboardStats } = await import("./dashboard.service");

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
      [{ where: { deletedAt: null, status: { in: ["Resolved", "Closed"] }, assignedToId: "ai-agent" } }],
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
