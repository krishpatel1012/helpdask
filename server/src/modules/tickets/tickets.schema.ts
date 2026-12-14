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

// GET /api/tickets?subject=refund&sender=riya&category=RefundRequest&status=Open&sortBy=subject&sortOrder=asc.
// Every filter is optional; the default is every ticket, newest first.
export const listTicketsQuerySchema = z.object({
  subject: searchText,
  // Matches the sender's name or email.
  sender: searchText,
  category: z.enum(TicketCategory, { error: "Unknown category." }).optional(),
  status: z.enum(TicketStatus, { error: "Unknown status." }).optional(),
  sortBy: z.enum(ticketSortFields, { error: "Unknown sort field." }).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"], { error: "Sort order must be asc or desc." }).default("desc"),
});

export type ListTicketsQuery = z.infer<typeof listTicketsQuerySchema>;
