import { z } from "zod";
import { TicketCategory, TicketStatus } from "../../generated/prisma/enums";

// Keep in sync with TICKET_SORT_FIELDS and ticketListParamsSchema in client/src/lib/tickets.ts.
// Only these columns can be sorted on, so no other field name reaches Prisma.
export const ticketSortFields = [
  "id",
  "subject",
  "studentEmail",
  "category",
  "status",
  "createdAt",
] as const;

// Text typed into a column filter. Blank means "no filter".
const searchText = z
  .string()
  .trim()
  .max(200, { error: "Filter must be at most 200 characters." })
  .transform((value) => value || undefined)
  .optional();

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

// GET /api/tickets?subject=refund&sender=riya&category=RefundRequest&status=Open
//   &sortBy=subject&sortOrder=asc&page=2&pageSize=20
// Every filter is optional; the default is the first 20 tickets, newest first.
export const listTicketsQuerySchema = z.object({
  subject: searchText,
  // Matches the sender's name or email.
  sender: searchText,
  category: z.enum(TicketCategory, { error: "Unknown category." }).optional(),
  status: z.enum(TicketStatus, { error: "Unknown status." }).optional(),
  sortBy: z.enum(ticketSortFields, { error: "Unknown sort field." }).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"], { error: "Sort order must be asc or desc." }).default("desc"),
  // 1-based. A page past the end returns no tickets (and the real total).
  page: z.coerce
    .number<string>({ error: "Page must be a whole number of at least 1." })
    .int({ error: "Page must be a whole number of at least 1." })
    .min(1, { error: "Page must be a whole number of at least 1." })
    .default(1),
  pageSize: z.coerce
    .number<string>({ error: `Page size must be between 1 and ${MAX_PAGE_SIZE}.` })
    .int({ error: `Page size must be between 1 and ${MAX_PAGE_SIZE}.` })
    .min(1, { error: `Page size must be between 1 and ${MAX_PAGE_SIZE}.` })
    .max(MAX_PAGE_SIZE, { error: `Page size must be between 1 and ${MAX_PAGE_SIZE}.` })
    .default(DEFAULT_PAGE_SIZE),
});

export type ListTicketsQuery = z.infer<typeof listTicketsQuerySchema>;

// GET /api/tickets/:id. Anything but a positive whole number is treated as "not found".
export const ticketIdParamsSchema = z.object({
  id: z.coerce.number<string>().int().positive().max(2_147_483_647),
});
