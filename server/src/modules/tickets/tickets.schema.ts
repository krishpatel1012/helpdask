import { z } from "zod";

// Keep in sync with TICKET_SORT_FIELDS and ticketSortSchema in client/src/lib/tickets.ts.
// Only these columns can be sorted on, so no other field name reaches Prisma.
export const ticketSortFields = ["id", "subject", "studentEmail", "status", "createdAt"] as const;

// GET /api/tickets?sortBy=subject&sortOrder=asc. Defaults to newest first.
export const listTicketsQuerySchema = z.object({
  sortBy: z.enum(ticketSortFields, { error: "Unknown sort field." }).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"], { error: "Sort order must be asc or desc." }).default("desc"),
});

export type ListTicketsQuery = z.infer<typeof listTicketsQuerySchema>;
