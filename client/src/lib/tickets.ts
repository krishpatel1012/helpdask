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

// Keep in sync with the TicketCategory enum in server/prisma/schema.prisma.
export const TicketCategory = {
  GeneralQuestion: "GeneralQuestion",
  TechnicalQuestion: "TechnicalQuestion",
  RefundRequest: "RefundRequest",
} as const;
export type TicketCategory = (typeof TicketCategory)[keyof typeof TicketCategory];

export const TICKET_CATEGORY_LABELS: Record<TicketCategory, string> = {
  GeneralQuestion: "General question",
  TechnicalQuestion: "Technical question",
  RefundRequest: "Refund request",
};

// One ticket as returned by GET /api/tickets (see server/src/modules/tickets/tickets.service.ts).
export type Ticket = {
  id: number;
  subject: string;
  studentEmail: string;
  studentName: string | null;
  status: TicketStatus;
  // Null until the AI or an agent sets it.
  category: TicketCategory | null;
  createdAt: string;
};

// Keep in sync with ticketSortFields and listTicketsQuerySchema in
// server/src/modules/tickets/tickets.schema.ts. The server does the filtering and sorting.
export const TICKET_SORT_FIELDS = [
  "id",
  "subject",
  "studentEmail",
  "category",
  "status",
  "createdAt",
] as const;
export type TicketSortField = (typeof TICKET_SORT_FIELDS)[number];

// Text typed into a column filter. Blank means "no filter".
const searchText = z
  .string()
  .trim()
  .max(200, { error: "Filter must be at most 200 characters." })
  .transform((value) => value || undefined)
  .optional();

export const ticketListParamsSchema = z.object({
  subject: searchText,
  // Matches the sender's name or email.
  sender: searchText,
  category: z.enum(TicketCategory, { error: "Unknown category." }).optional(),
  status: z.enum(TicketStatus, { error: "Unknown status." }).optional(),
  sortBy: z.enum(TICKET_SORT_FIELDS, { error: "Unknown sort field." }).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"], { error: "Sort order must be asc or desc." }).default("desc"),
});
// A missing filter means "any".
export type TicketListParams = z.infer<typeof ticketListParamsSchema>;
export type TicketFilterParam = "subject" | "sender" | "category" | "status";
export const TICKET_FILTER_PARAMS: TicketFilterParam[] = ["subject", "sender", "category", "status"];

export const DEFAULT_TICKET_SORT = { sortBy: "createdAt", sortOrder: "desc" } as const;

// Reads the filters and sort from URL search params. An invalid value is dropped:
// a bad filter is ignored, a bad sort falls back to newest first.
export function parseTicketListParams(params: URLSearchParams): TicketListParams {
  const result: TicketListParams = { ...DEFAULT_TICKET_SORT };
  for (const key of TICKET_FILTER_PARAMS) {
    const parsed = ticketListParamsSchema.shape[key].safeParse(params.get(key) ?? undefined);
    if (parsed.success && parsed.data) Object.assign(result, { [key]: parsed.data });
  }
  const sort = ticketListParamsSchema.pick({ sortBy: true, sortOrder: true }).safeParse({
    sortBy: params.get("sortBy") ?? undefined,
    sortOrder: params.get("sortOrder") ?? undefined,
  });
  if (sort.success) Object.assign(result, sort.data);
  return result;
}

// The tickets matching `params`, in the order the server sorted them.
// Rejects on a non-2xx status, and with a CanceledError when `signal` aborts.
export async function fetchTickets(
  params: TicketListParams,
  signal: AbortSignal,
): Promise<Ticket[]> {
  const { data } = await api.get<{ tickets: Ticket[] }>("/tickets", { params, signal });
  return data.tickets;
}

// Use with useQuery. Invalidate ["tickets"] after creating or changing a ticket (covers every
// filter and sort). The previous rows stay on screen while a new filter or sort loads.
export const ticketsQuery = (params: TicketListParams) =>
  queryOptions({
    queryKey: ["tickets", params],
    queryFn: ({ signal }) => fetchTickets(params, signal),
    placeholderData: keepPreviousData,
  });
