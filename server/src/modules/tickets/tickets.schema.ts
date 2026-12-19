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

// The statuses agents see and set. New and Processing belong to auto-resolve: those tickets are
// hidden from the list, and agents can't move a ticket back into them.
// Keep in sync with EDITABLE_STATUSES in client/src/lib/tickets.ts.
export const editableStatuses = [TicketStatus.Open, TicketStatus.Resolved, TicketStatus.Closed] as const;

// While a ticket has one of these statuses agents can't change its assignee, and an admin who
// assigns it to someone reopens it (see updateTicket).
// Keep in sync with ASSIGNMENT_LOCKED_STATUSES in client/src/lib/tickets.ts.
export const assignmentLockedStatuses: readonly TicketStatus[] = [
  TicketStatus.Resolved,
  TicketStatus.Closed,
];

// PostgreSQL can't store or compare text with a NUL character (%00 in a URL): refuse it here.
const hasNoNul = (value: string) => !value.includes("\0");

// Text typed into a column filter. Blank means "no filter".
const searchText = z
  .string()
  .trim()
  .max(200, { error: "Filter must be at most 200 characters." })
  .refine(hasNoNul, { error: "Filter has an invalid character." })
  .transform((value) => value || undefined)
  .optional();

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

// GET /api/tickets?subject=refund&sender=riya&category=RefundRequest&status=Open&resolvedBy=ai
//   &assignedTo=me&assignee=none&sortBy=subject&sortOrder=asc&page=2&pageSize=20
// Every filter is optional; the default is the first 20 tickets, newest first.
export const listTicketsQuerySchema = z.object({
  subject: searchText,
  // Matches the sender's name or email.
  sender: searchText,
  category: z.enum(TicketCategory, { error: "Unknown category." }).optional(),
  status: z.enum(editableStatuses, { error: "Unknown status." }).optional(),
  // "ai": the tickets the dashboard counts as resolved automatically.
  resolvedBy: z.enum(["ai"], { error: "Unknown resolver." }).optional(),
  // "me": only the tickets assigned to the logged-in user (the My tickets page). No user ids,
  // so the param can't list another agent's tickets.
  assignedTo: z.enum(["me"], { error: "Unknown assignee." }).optional(),
  // "none" = unassigned, else a user id: the tickets assigned to that admin or agent. An unknown
  // id matches nothing. Separate from assignedTo "me"; with both, both must match.
  assignee: z
    .string({ error: "Unknown assignee." })
    .trim()
    .max(100, { error: "Unknown assignee." })
    .refine(hasNoNul, { error: "Unknown assignee." })
    .transform((value) => value || undefined)
    .optional(),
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

// GET /api/tickets/deleted?page=2&pageSize=20: no filters or sort, the last deleted first.
export const listDeletedTicketsQuerySchema = listTicketsQuerySchema.pick({
  page: true,
  pageSize: true,
});

export type ListDeletedTicketsQuery = z.infer<typeof listDeletedTicketsQuerySchema>;

// PATCH /api/tickets/:id { status?, category?, assignedToId? }: changes any of these; at least
// one must be given. category null = None (Uncategorized). assignedToId is a user id from
// GET /api/tickets/assignees, or null to unassign.
// Keep in sync with updateTicketSchema in client/src/lib/tickets.ts.
export const updateTicketSchema = z
  .object({
    status: z.enum(editableStatuses, { error: "Unknown status." }).optional(),
    // null = None (Uncategorized).
    category: z.enum(TicketCategory, { error: "Unknown category." }).nullable().optional(),
    assignedToId: z
      .string({ error: "Choose an agent." })
      .trim()
      .min(1, { error: "Choose an agent." })
      .max(100, { error: "Choose an agent." })
      .nullable()
      .optional(),
  })
  .refine(
    (changes) =>
      changes.status !== undefined ||
      changes.category !== undefined ||
      changes.assignedToId !== undefined,
    { error: "Nothing to change.", path: ["body"] },
  );

export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;

// GET / PATCH /api/tickets/:id. Anything but a positive whole number is treated as "not found".
export const ticketIdParamsSchema = z.object({
  id: z.coerce.number<string>().int().positive().max(2_147_483_647),
});

export const MAX_REPLY_LENGTH = 10_000;

// POST /api/tickets/:id/replies { body }: adds a reply to the ticket.
// Keep in sync with createReplySchema in client/src/lib/tickets.ts.
export const createReplySchema = z.object({
  body: z
    .string({ error: "Write a reply." })
    .trim()
    .min(1, { error: "Write a reply." })
    .max(MAX_REPLY_LENGTH, { error: "Reply must be at most 10,000 characters." }),
});

export type CreateReplyInput = z.infer<typeof createReplySchema>;

// POST /api/tickets/:id/replies/polish { body }: the draft to improve, same rules as a reply.
export const polishReplySchema = createReplySchema;

export type PolishReplyInput = z.infer<typeof polishReplySchema>;
