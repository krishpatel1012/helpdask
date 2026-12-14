import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { z } from "zod";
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

// Keep in sync with ticketSortFields and listTicketsQuerySchema in
// server/src/modules/tickets/tickets.schema.ts. The server does the sorting.
export const TICKET_SORT_FIELDS = ["id", "subject", "studentEmail", "status", "createdAt"] as const;
export type TicketSortField = (typeof TICKET_SORT_FIELDS)[number];

export const ticketSortSchema = z.object({
  sortBy: z.enum(TICKET_SORT_FIELDS, { error: "Unknown sort field." }).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"], { error: "Sort order must be asc or desc." }).default("desc"),
});
export type TicketSort = z.infer<typeof ticketSortSchema>;

export const DEFAULT_TICKET_SORT: TicketSort = { sortBy: "createdAt", sortOrder: "desc" };

// Reads the sort from URL search params; anything invalid falls back to newest first.
export function parseTicketSort(params: URLSearchParams): TicketSort {
  const parsed = ticketSortSchema.safeParse({
    sortBy: params.get("sortBy") ?? undefined,
    sortOrder: params.get("sortOrder") ?? undefined,
  });
  return parsed.success ? parsed.data : DEFAULT_TICKET_SORT;
}

// All tickets, in the order the server sorted them.
// Rejects on a non-2xx status, and with a CanceledError when `signal` aborts.
export async function fetchTickets(sort: TicketSort, signal: AbortSignal): Promise<Ticket[]> {
  const { data } = await api.get<{ tickets: Ticket[] }>("/tickets", { params: sort, signal });
  return data.tickets;
}

// Use with useQuery. Invalidate ["tickets"] after creating or changing a ticket (covers every sort).
// The previous rows stay on screen while a new sort loads.
export const ticketsQuery = (sort: TicketSort) =>
  queryOptions({
    queryKey: ["tickets", sort],
    queryFn: ({ signal }) => fetchTickets(sort, signal),
    placeholderData: keepPreviousData,
  });
