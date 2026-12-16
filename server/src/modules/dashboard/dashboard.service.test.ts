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

// count() answers, in the order the service asks: total, open, resolved by the AI agent.
function counts(total: number, open: number, byAi: number) {
  count.mockResolvedValueOnce(total).mockResolvedValueOnce(open).mockResolvedValueOnce(byAi);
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
  test("counts all tickets, open ones, those the AI agent resolved, and tickets per day", async () => {
    counts(30, 12, 7);
    raw(7265.6);

    expect(await getDashboardStats({ timeZone: "Asia/Kolkata" })).toEqual({
      totalTickets: 30,
      openTickets: 12,
      resolvedByAi: 7,
      resolvedByAiPercent: 23.3,
      averageResolutionSeconds: 7266,
      ticketsPerDay: perDay,
    });
    expect(count.mock.calls).toEqual([
      [],
      [{ where: { status: "Open" } }],
      [{ where: { status: { in: ["Resolved", "Closed"] }, assignedToId: "ai-agent" } }],
    ]);
  });

  test("groups the last 30 days by day in the viewer's time zone, sent as a parameter", async () => {
    counts(1, 1, 0);
    raw(null);

    await getDashboardStats({ timeZone: "Asia/Kolkata" });

    const { sql, values } = rawCall(1);
    expect(sql).toContain("generate_series");
    expect(sql).toContain("LEFT JOIN");
    // The time zone is a bound value, never pasted into the SQL text.
    expect(sql).not.toContain("Asia/Kolkata");
    expect(values).toContain("Asia/Kolkata");
    expect(values).toContain(29);
  });

  test("reports 0 % and no average when there are no tickets", async () => {
    counts(0, 0, 0);
    raw(null);

    expect(await getDashboardStats({ timeZone: "UTC" })).toMatchObject({
      totalTickets: 0,
      resolvedByAiPercent: 0,
      averageResolutionSeconds: null,
    });
  });
});
