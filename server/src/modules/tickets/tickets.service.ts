import { prisma } from "../../lib/db";
import type { Prisma } from "../../generated/prisma/client";
import type { ListTicketsQuery } from "./tickets.schema";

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

// The fields of one ticket on its detail page: the list fields plus the email text.
export const ticketDetailSelect = {
  ...ticketSelect,
  body: true,
  updatedAt: true,
} as const;

export class TicketNotFoundError extends Error {
  constructor() {
    super("Ticket not found.");
  }
}

// One ticket with its email text. Throws TicketNotFoundError when no ticket has this id.
export async function getTicket(id: number) {
  const ticket = await prisma.ticket.findUnique({ where: { id }, select: ticketDetailSelect });
  if (!ticket) throw new TicketNotFoundError();
  return ticket;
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
// creation millisecond) so the order is stable between requests.
export async function listTickets({
  subject,
  sender,
  category,
  status,
  sortBy,
  sortOrder,
  page,
  pageSize,
}: ListTicketsQuery) {
  const where: Prisma.TicketWhereInput = {
    status,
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
