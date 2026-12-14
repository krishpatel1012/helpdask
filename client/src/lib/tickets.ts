import { queryOptions } from "@tanstack/react-query";
import { api } from "./api";

// Keep in sync with the TicketStatus enum in server/prisma/schema.prisma.
export const TicketStatus = {
  Open: "Open",
  Resolved: "Resolved",
  Closed: "Closed",
} as const;
export type TicketStatus = (typeof TicketStatus)[keyof typeof TicketStatus];

// One ticket as returned by GET /api/tickets (see server/src/modules/tickets/tickets.service.ts).
export type Ticket = {
  id: number;
  subject: string;
  studentEmail: string;
  studentName: string | null;
  status: TicketStatus;
  createdAt: string;
};

// All tickets, newest first (the server sorts them).
// Rejects on a non-2xx status, and with a CanceledError when `signal` aborts.
export async function fetchTickets(signal: AbortSignal): Promise<Ticket[]> {
  const { data } = await api.get<{ tickets: Ticket[] }>("/tickets", { signal });
  return data.tickets;
}

// Use with useQuery. Invalidate ["tickets"] after creating or changing a ticket.
export const ticketsQuery = queryOptions({
  queryKey: ["tickets"],
  queryFn: ({ signal }) => fetchTickets(signal),
});
