import { AI_AGENT_ID } from "../../lib/ai-agent";
import { prisma } from "../../lib/db";
import type { Prisma } from "../../generated/prisma/client";
import { Role } from "../../lib/permissions";
import { NotificationType, TicketStatus } from "../../generated/prisma/enums";
import { clearAssignmentNotifications } from "../notifications/notifications.service";
import {
  assignmentLockedStatuses,
  type CreateReplyInput,
  type ListDeletedTicketsQuery,
  type ListTicketsQuery,
  type UpdateTicketInput,
} from "./tickets.schema";

// The only ticket fields sent to clients (ticket list and inbound email webhook).
export const ticketSelect = {
  id: true,
  subject: true,
  studentEmail: true,
  studentName: true,
  status: true,
  category: true,
  createdAt: true,
} as const;

// Who a ticket can be assigned to, and the only user fields sent with a ticket.
const assigneeSelect = { id: true, name: true } as const;

// One message in a ticket's thread: from an admin / agent (author), from the student
// (fromStudent, no author), or the automatic answer of auto-resolve (fromAi, no author). An agent's author is null only if the user row was really deleted.
const replySelect = {
  id: true,
  body: true,
  createdAt: true,
  fromStudent: true,
  fromAi: true,
  // With the address of the author's photo, shown next to the name.
  author: { select: { ...assigneeSelect, image: true } },
} as const;

// The fields of one ticket on its detail page: the list fields plus the email text, who
// it is assigned to (null = Unassigned) and its replies, oldest first.
export const ticketDetailSelect = {
  ...ticketSelect,
  body: true,
  updatedAt: true,
  assignedTo: { select: assigneeSelect },
  replies: { select: replySelect, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
} as const satisfies Prisma.TicketSelect;

export class TicketNotFoundError extends Error {
  constructor() {
    super("Ticket not found.");
  }
}

export class AssigneeNotFoundError extends Error {
  constructor() {
    super("Unknown agent.");
  }
}

export class AssignmentLockedError extends Error {
  constructor() {
    super("A resolved or closed ticket can't be reassigned. Reopen it first.");
  }
}

// Tickets auto-resolve is still working on: not shown in the list until they are Resolved or Open.
const hiddenStatuses: TicketStatus[] = [TicketStatus.New, TicketStatus.Processing];

// Users a ticket can be assigned to: admins and agents that are not deleted. Not the AI agent:
// only auto-resolve assigns tickets to it.
export const assignableUser = {
  id: { not: AI_AGENT_ID },
  deletedAt: null,
  role: { in: [Role.Admin, Role.Agent] },
} satisfies Prisma.UserWhereInput;

// One ticket with its email text. Throws TicketNotFoundError when no ticket has this id or it
// is deleted.
export async function getTicket(id: number) {
  const ticket = await prisma.ticket.findUnique({
    where: { id, deletedAt: null },
    select: ticketDetailSelect,
  });
  if (!ticket) throw new TicketNotFoundError();
  return ticket;
}

// Everyone a ticket can be assigned to, by name.
export function listAssignees() {
  return prisma.user.findMany({
    where: assignableUser,
    select: assigneeSelect,
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

// The resolvedAt and resolvedById (`actorId`) to save with a status change: set the first time a
// ticket is Resolved or Closed, kept while it stays done (Resolved <-> Closed), cleared when it is
// opened again. Empty = leave them as they are.
function resolutionFor(status: TicketStatus | undefined, current: Date | null, actorId: string) {
  if (status === TicketStatus.Open) return { resolvedAt: null, resolvedById: null };
  if ((status === TicketStatus.Resolved || status === TicketStatus.Closed) && !current) {
    return { resolvedAt: new Date(), resolvedById: actorId };
  }
  return {};
}

// Changes the status, category and / or assignee (null = unassign); fields left out stay as
// they are. `actor` is the logged-in user: they are saved as the one who resolved it (also when
// it is assigned to someone else), and assigning the ticket to someone else notifies
// them (a TicketAssigned notification); assigning it to yourself, or to whoever already has
// it, doesn't. Reassigning or unassigning it removes the previous assignee's TicketAssigned
// notifications for it. Throws TicketNotFoundError, AssigneeNotFoundError (unknown, deleted or not an
// admin / agent) or AssignmentLockedError (the assignee would change on a ticket that is Resolved
// or Closed after this change; reopening and reassigning it together is fine). An admin assigning
// a Resolved or Closed ticket to someone, without naming a status, reopens it instead. Sending the
// current assignee is never an error: it changes nothing.
export async function updateTicket(
  id: number,
  { status: requestedStatus, category, assignedToId }: UpdateTicketInput,
  { id: actorId, role }: { id: string; role?: string | null },
) {
  return prisma.$transaction(async (tx) => {
    if (assignedToId) {
      // Lock the user row until this transaction ends, so deleteUser can't mark them deleted
      // between the check below and the update: a delete running now finishes first (and the
      // check then sees deletedAt), and a later delete waits and then unassigns this ticket.
      // Locked before the ticket, the same order as deleteUser, so the two can't deadlock.
      await tx.$queryRaw`SELECT 1 FROM "user" WHERE id = ${assignedToId} FOR SHARE`;
    }
    // Lock the ticket row too: two changes at the same moment then run one after the other, so
    // the second one sees the assignee the first one set (and its notification).
    await tx.$queryRaw`SELECT 1 FROM ticket WHERE id = ${id} FOR UPDATE`;
    const ticket = await tx.ticket.findUnique({
      where: { id, deletedAt: null },
      select: { status: true, resolvedAt: true, assignedToId: true },
    });
    if (!ticket) throw new TicketNotFoundError();
    const reassigning = assignedToId !== undefined && assignedToId !== ticket.assignedToId;
    // The status read under the lock: a ticket closed at the same moment is seen as closed.
    let status = requestedStatus;
    if (reassigning && assignmentLockedStatuses.includes(status ?? ticket.status)) {
      const reopens = role === Role.Admin && assignedToId !== null && status === undefined;
      if (!reopens) throw new AssignmentLockedError();
      status = TicketStatus.Open;
    }
    if (reassigning && assignedToId) {
      const assignee = await tx.user.findFirst({
        where: { AND: [{ id: assignedToId }, assignableUser] },
        select: { id: true },
      });
      if (!assignee) throw new AssigneeNotFoundError();
    }
    if (reassigning) {
      await clearAssignmentNotifications(tx, id);
      if (assignedToId && assignedToId !== actorId) {
        await tx.notification.create({
          data: {
            type: NotificationType.TicketAssigned,
            userId: assignedToId,
            actorId,
            ticketId: id,
          },
          select: { id: true },
        });
      }
    }
    return tx.ticket.update({
      where: { id },
      data: {
        status,
        category,
        assignedToId,
        ...resolutionFor(status, ticket.resolvedAt, actorId),
      },
      select: ticketDetailSelect,
    });
  });
}

// Soft-deletes a ticket: the row and its replies stay in the database, but it disappears from
// the lists, the dashboard numbers and its own page. Its assignment notifications are removed,
// so the bell doesn't point to it. Throws TicketNotFoundError (unknown or already deleted).
export async function deleteTicket(id: number) {
  await prisma.$transaction(async (tx) => {
    // Takes the row lock, so a change running at the same time (updateTicket) finishes first or
    // then finds the ticket deleted.
    const deleted = await tx.ticket.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (deleted.count === 0) throw new TicketNotFoundError();
    await clearAssignmentNotifications(tx, id);
  });
}

// One page of the deleted tickets, the last deleted first, and how many there are in total.
export async function listDeletedTickets({ page, pageSize }: ListDeletedTicketsQuery) {
  const where = { deletedAt: { not: null } } satisfies Prisma.TicketWhereInput;
  const [tickets, total] = await prisma.$transaction([
    prisma.ticket.findMany({
      select: { ...ticketSelect, deletedAt: true },
      where,
      orderBy: [{ deletedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.ticket.count({ where }),
  ]);
  return { tickets, total };
}

// Undoes deleteTicket: the ticket is back as it was, with its status, assignee and replies.
// One deleted while auto-resolve had it (New / Processing) comes back Open, without the AI
// agent: its job skipped it, so it would stay hidden. Throws TicketNotFoundError (unknown or
// not deleted).
export async function restoreTicket(id: number) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM ticket WHERE id = ${id} FOR UPDATE`;
    const ticket = await tx.ticket.findUnique({
      where: { id, deletedAt: { not: null } },
      select: { status: true, assignedToId: true },
    });
    if (!ticket) throw new TicketNotFoundError();
    const unfinished = hiddenStatuses.includes(ticket.status);
    await tx.ticket.update({
      where: { id },
      data: {
        deletedAt: null,
        status: unfinished ? TicketStatus.Open : undefined,
        assignedToId: unfinished && ticket.assignedToId === AI_AGENT_ID ? null : undefined,
      },
      select: { id: true },
    });
  });
}

// Adds a reply written by `authorId` (the logged-in admin or agent) and returns the ticket
// with its thread. The ticket's updatedAt moves. Saved only: nothing is emailed yet. Throws
// TicketNotFoundError.
export async function addReply(
  ticketId: number,
  authorId: string,
  { body }: CreateReplyInput,
) {
  return prisma.$transaction(async (tx) => {
    // Locked, so deleteTicket can't delete it between this check and the reply.
    await tx.$queryRaw`SELECT 1 FROM ticket WHERE id = ${ticketId} FOR UPDATE`;
    const ticket = await tx.ticket.findUnique({
      where: { id: ticketId, deletedAt: null },
      select: { id: true },
    });
    if (!ticket) throw new TicketNotFoundError();
    await tx.reply.create({ data: { ticketId, authorId, body }, select: { id: true } });
    return tx.ticket.update({
      where: { id: ticketId },
      data: { updatedAt: new Date() },
      select: ticketDetailSelect,
    });
  });
}

// Prisma's `contains` becomes ILIKE without escaping, so "%" or "_" typed in a filter would
// match anything. Escape them (and the escape character) to match the text literally.
function literal(text: string) {
  return text.replace(/[\\%_]/g, "\\$&");
}

// Tickets without a category go last in both directions; categories sort in enum order.
function sortKey(
  sortBy: Exclude<ListTicketsQuery["sortBy"], "id">,
  sortOrder: ListTicketsQuery["sortOrder"],
): Prisma.TicketOrderByWithRelationInput {
  return sortBy === "category"
    ? { category: { sort: sortOrder, nulls: "last" } }
    : { [sortBy]: sortOrder };
}

// One page of the tickets matching every given filter, in the requested order, and how many
// match in total. Text filters are
// case-insensitive "contains" matches. The id breaks ties (same subject, status, or
// creation millisecond) so the order is stable between requests. `userId` is the logged-in
// user, for assignedTo "me".
export async function listTickets(
  {
    subject,
    sender,
    category,
    status,
    resolvedBy,
    assignedTo,
    assignee,
    sortBy,
    sortOrder,
    page,
    pageSize,
  }: ListTicketsQuery,
  userId: string,
) {
  const where: Prisma.TicketWhereInput = {
    deletedAt: null,
    status: status ?? { notIn: hiddenStatuses },
    assignedToId: assignedTo === "me" ? userId : undefined,
    AND: [
      // Resolved by AI: the same rule as the dashboard's resolvedByAi count.
      ...(resolvedBy === "ai"
        ? [{ status: { in: [TicketStatus.Resolved, TicketStatus.Closed] }, resolvedById: AI_AGENT_ID }]
        : []),
      ...(assignee ? [{ assignedToId: assignee === "none" ? null : assignee }] : []),
    ],
    category,
    subject: subject ? { contains: literal(subject), mode: "insensitive" } : undefined,
    OR: sender
      ? [
          { studentEmail: { contains: literal(sender), mode: "insensitive" } },
          { studentName: { contains: literal(sender), mode: "insensitive" } },
        ]
      : undefined,
  };
  // One transaction, so the page and the total come from the same snapshot.
  const [tickets, total] = await prisma.$transaction([
    prisma.ticket.findMany({
      select: ticketSelect,
      where,
      orderBy:
        sortBy === "id" ? [{ id: sortOrder }] : [sortKey(sortBy, sortOrder), { id: sortOrder }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.ticket.count({ where }),
  ]);
  return { tickets, total };
}
