import { AI_AGENT_ID } from "../../lib/ai-agent";
import { prisma } from "../../lib/db";
import { TicketStatus } from "../../generated/prisma/enums";
import { assignableUser } from "../tickets/tickets.service";
import type { DashboardQuery } from "./dashboard.schema";

// Resolved and Closed both count as done.
const doneStatuses = [TicketStatus.Resolved, TicketStatus.Closed];

// The bar chart covers the last 30 days, today included.
export const CHART_DAYS = 30;

// The numbers on the dashboard (GET /api/dashboard):
// Deleted tickets count nowhere.
// - totalTickets: every ticket, including New / Processing ones auto-resolve is working on.
// - openTickets: tickets waiting for an agent (status Open).
// - myOpenTickets: Open tickets assigned to the logged-in user (`userId`), for the sidebar's
//   "My tickets" link.
// - resolvedByAi: Resolved or Closed tickets the AI agent resolved (resolvedById), whoever they
//   are assigned to now.
// - resolvedByAiPercent: resolvedByAi out of totalTickets, rounded to one decimal; 0 when there
//   are no tickets.
// - averageResolutionSeconds: average time from arrival to resolvedAt over Resolved / Closed
//   tickets; null when none is resolved yet.
// - ticketsPerDay: how many tickets arrived on each of the last 30 days, oldest first (today
//   last), days counted in `timeZone`; days without tickets have count 0.
// One transaction, so all numbers come from the same snapshot.
export async function getDashboardStats({ timeZone }: DashboardQuery, userId: string) {
  const [totalTickets, openTickets, resolvedByAi, myOpenTickets, average, ticketsPerDay] =
    await prisma.$transaction([
      prisma.ticket.count({ where: { deletedAt: null } }),
      prisma.ticket.count({ where: { deletedAt: null, status: TicketStatus.Open } }),
      prisma.ticket.count({
        where: { deletedAt: null, status: { in: doneStatuses }, resolvedById: AI_AGENT_ID },
      }),
      prisma.ticket.count({
        where: { deletedAt: null, status: TicketStatus.Open, assignedToId: userId },
      }),
      prisma.$queryRaw<{ seconds: number | null }[]>`
        SELECT AVG(EXTRACT(EPOCH FROM ("resolvedAt" - "createdAt")))::float8 AS seconds
        FROM "ticket"
        WHERE "deletedAt" IS NULL AND "resolvedAt" IS NOT NULL AND "status" IN ('Resolved', 'Closed')`,
      // createdAt is stored in UTC: turn it into the viewer's local day before grouping.
      prisma.$queryRaw<{ date: string; count: number }[]>`
        SELECT to_char(day, 'YYYY-MM-DD') AS date, COUNT(t.id)::int AS count
        FROM generate_series(
          (now() AT TIME ZONE ${timeZone})::date - ${CHART_DAYS - 1}::int,
          (now() AT TIME ZONE ${timeZone})::date,
          interval '1 day'
        ) AS day
        LEFT JOIN "ticket" t
          ON ((t."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone})::date = day::date
          AND t."deletedAt" IS NULL
        GROUP BY day
        ORDER BY day`,
    ]);
  const seconds = average[0]?.seconds;
  return {
    totalTickets,
    openTickets,
    myOpenTickets,
    resolvedByAi,
    resolvedByAiPercent: totalTickets ? Math.round((resolvedByAi / totalTickets) * 1000) / 10 : 0,
    averageResolutionSeconds: seconds == null ? null : Math.round(seconds),
    ticketsPerDay,
  };
}

// How many tickets per user; userId null = nobody.
type UserCount = { userId: string | null; count: number };

// How the tickets are spread over the team (GET /api/dashboard/workload), most open tickets
// first. Deleted tickets count nowhere.
// - agents: every admin and agent that is not deleted (not the AI agent), also without tickets.
// - openTickets: Open tickets assigned to them.
// - resolvedThisWeek: Resolved or Closed tickets they resolved themselves (resolvedById),
//   whoever they are assigned to, since Monday 00:00 of the current week in `timeZone`.
// - unassignedOpen: Open tickets assigned to nobody.
export async function getTeamWorkload({ timeZone }: DashboardQuery) {
  const [users, open, resolved] = await prisma.$transaction([
    prisma.user.findMany({ where: assignableUser, select: { id: true, name: true } }),
    prisma.$queryRaw<UserCount[]>`
      SELECT "assignedToId" AS "userId", COUNT(*)::int AS count
      FROM "ticket"
      WHERE "deletedAt" IS NULL AND "status" = 'Open'
      GROUP BY "assignedToId"`,
    // The week starts on Monday in the viewer's zone; resolvedAt is stored in UTC, so that
    // moment is turned back into UTC to compare.
    prisma.$queryRaw<UserCount[]>`
      SELECT "resolvedById" AS "userId", COUNT(*)::int AS count
      FROM "ticket"
      WHERE "deletedAt" IS NULL
        AND "status" IN ('Resolved', 'Closed')
        AND "resolvedAt" >= (
          date_trunc('week', now() AT TIME ZONE ${timeZone}) AT TIME ZONE ${timeZone}
        ) AT TIME ZONE 'UTC'
      GROUP BY "resolvedById"`,
  ]);
  const openBy = new Map(open.map(({ userId, count }) => [userId, count]));
  const resolvedBy = new Map(resolved.map(({ userId, count }) => [userId, count]));
  const agents = users
    .map(({ id, name }) => ({
      id,
      name,
      openTickets: openBy.get(id) ?? 0,
      resolvedThisWeek: resolvedBy.get(id) ?? 0,
    }))
    .sort((a, b) => b.openTickets - a.openTickets || a.name.localeCompare(b.name));
  return { agents, unassignedOpen: openBy.get(null) ?? 0 };
}
