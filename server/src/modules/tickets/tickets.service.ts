import { prisma } from "../../lib/db";
import type { ListTicketsQuery } from "./tickets.schema";

// The only ticket fields sent to clients (ticket list and inbound email webhook).
export const ticketSelect = {
  id: true,
  subject: true,
  studentEmail: true,
  studentName: true,
  status: true,
  createdAt: true,
} as const;

// All tickets in the requested order. The id breaks ties (same subject, status, or
// creation millisecond) so the order is stable between requests.
export function listTickets({ sortBy, sortOrder }: ListTicketsQuery) {
  return prisma.ticket.findMany({
    select: ticketSelect,
    orderBy: sortBy === "id" ? [{ id: sortOrder }] : [{ [sortBy]: sortOrder }, { id: sortOrder }],
  });
}
