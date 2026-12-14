import { prisma } from "../../lib/db";

// The only ticket fields sent to clients (ticket list and inbound email webhook).
export const ticketSelect = {
  id: true,
  subject: true,
  studentEmail: true,
  studentName: true,
  status: true,
  createdAt: true,
} as const;

// All tickets, newest first. The id breaks ties between tickets created in the same millisecond.
export function listTickets() {
  return prisma.ticket.findMany({
    select: ticketSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}
