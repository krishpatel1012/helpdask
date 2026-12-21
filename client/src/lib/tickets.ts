import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { z } from "zod";
import { api } from "./api";

// Keep in sync with the TicketStatus enum in server/prisma/schema.prisma.
export const TicketStatus = {
  Open: "Open",
  Resolved: "Resolved",
  Closed: "Closed",
  // Auto-resolve: just arrived / the AI is trying to answer it. Not shown in the list.
  New: "New",
  Processing: "Processing",
} as const;
export type TicketStatus = (typeof TicketStatus)[keyof typeof TicketStatus];

// The statuses agents filter on and set. Keep in sync with editableStatuses in
// server/src/modules/tickets/tickets.schema.ts.
export const EDITABLE_STATUSES = [
  TicketStatus.Open,
  TicketStatus.Resolved,
  TicketStatus.Closed,
] as const;

// While a ticket has one of these statuses agents can't change its assignee (reopen it first), and
// an admin who assigns it to someone reopens it.
// Keep in sync with assignmentLockedStatuses in server/src/modules/tickets/tickets.schema.ts.
export const ASSIGNMENT_LOCKED_STATUSES: readonly TicketStatus[] = [
  TicketStatus.Resolved,
  TicketStatus.Closed,
];

export function isAssignmentLocked(status: TicketStatus) {
  return ASSIGNMENT_LOCKED_STATUSES.includes(status);
}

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

// Keep in sync with DEFAULT_PAGE_SIZE / MAX_PAGE_SIZE in server/src/modules/tickets/tickets.schema.ts.
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
// The choices offered on the Tickets page.
export const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export const ticketListParamsSchema = z.object({
  subject: searchText,
  // Matches the sender's name or email.
  sender: searchText,
  category: z.enum(TicketCategory, { error: "Unknown category." }).optional(),
  status: z.enum(EDITABLE_STATUSES, { error: "Unknown status." }).optional(),
  // "ai": the tickets the dashboard counts as resolved automatically.
  resolvedBy: z.enum(["ai"], { error: "Unknown resolver." }).optional(),
  // "me": only the tickets assigned to the logged-in user. Set by the My tickets page, not
  // read from the URL.
  assignedTo: z.enum(["me"], { error: "Unknown assignee." }).optional(),
  // "none" = unassigned, else a user id: the tickets assigned to that admin or agent.
  assignee: z
    .string({ error: "Unknown assignee." })
    .trim()
    .max(100, { error: "Unknown assignee." })
    .refine(hasNoNul, { error: "Unknown assignee." })
    .transform((value) => value || undefined)
    .optional(),
  sortBy: z.enum(TICKET_SORT_FIELDS, { error: "Unknown sort field." }).default("createdAt"),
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
// A missing filter means "any".
export type TicketListParams = z.infer<typeof ticketListParamsSchema>;
export type TicketFilterParam = "subject" | "sender" | "category" | "status";
export const TICKET_FILTER_PARAMS: TicketFilterParam[] = ["subject", "sender", "category", "status"];

// Filters without a column, set by links on the home page ("Resolved automatically", an agent in
// "Team workload") and shown as removable buttons in the filter bar.
export type TicketLinkFilter = "resolvedBy" | "assignee";
export const TICKET_LINK_FILTERS: TicketLinkFilter[] = ["resolvedBy", "assignee"];

export const DEFAULT_TICKET_SORT = { sortBy: "createdAt", sortOrder: "desc" } as const;

export const DEFAULT_TICKET_PAGE = { page: 1, pageSize: DEFAULT_PAGE_SIZE } as const;

// Reads the filters, sort and page from URL search params. An invalid value is dropped:
// a bad filter is ignored, a bad sort falls back to newest first, a bad page to the default.
export function parseTicketListParams(params: URLSearchParams): TicketListParams {
  const result: TicketListParams = { ...DEFAULT_TICKET_SORT, ...DEFAULT_TICKET_PAGE };
  for (const key of TICKET_FILTER_PARAMS) {
    const parsed = ticketListParamsSchema.shape[key].safeParse(params.get(key) ?? undefined);
    if (parsed.success && parsed.data) Object.assign(result, { [key]: parsed.data });
  }
  for (const key of TICKET_LINK_FILTERS) {
    const parsed = ticketListParamsSchema.shape[key].safeParse(params.get(key) ?? undefined);
    if (parsed.success && parsed.data) Object.assign(result, { [key]: parsed.data });
  }
  const sort = ticketListParamsSchema.pick({ sortBy: true, sortOrder: true }).safeParse({
    sortBy: params.get("sortBy") ?? undefined,
    sortOrder: params.get("sortOrder") ?? undefined,
  });
  if (sort.success) Object.assign(result, sort.data);
  for (const key of ["page", "pageSize"] as const) {
    const value = params.get(key);
    const parsed = ticketListParamsSchema.shape[key].safeParse(value ?? undefined);
    if (parsed.success) result[key] = parsed.data;
  }
  return result;
}

// One page of tickets and how many match the filters in total.
export type TicketPage = { tickets: Ticket[]; total: number };

// The page of tickets matching `params`, in the order the server sorted them.
// Rejects on a non-2xx status, and with a CanceledError when `signal` aborts.
export async function fetchTickets(
  params: TicketListParams,
  signal: AbortSignal,
): Promise<TicketPage> {
  const { data } = await api.get<TicketPage>("/tickets", { params, signal });
  return data;
}

// Use with useQuery. Invalidate ["tickets"] after creating or changing a ticket (covers every
// filter, sort and page). The previous rows stay on screen while another page loads.
export const ticketsQuery = (params: TicketListParams) =>
  queryOptions({
    queryKey: ["tickets", params],
    queryFn: ({ signal }) => fetchTickets(params, signal),
    placeholderData: keepPreviousData,
  });

// One ticket as returned by GET /api/tickets/:id (ticketDetailSelect on the server).
// Someone a ticket can be assigned to (an admin or agent).
export type Assignee = { id: string; name: string };

// One message in a ticket's thread: from an admin / agent (author), or from the student
// (fromStudent, author null). An agent's author is null only if the user was really deleted.
export type TicketReply = {
  id: number;
  body: string;
  createdAt: string;
  fromStudent: boolean;
  // The automatic answer of auto-resolve (author null).
  fromAi: boolean;
  // `image`: the address of their photo, null without one.
  author: (Assignee & { image: string | null }) | null;
};

export type TicketDetail = Ticket & {
  // The email text.
  body: string;
  updatedAt: string;
  // Null = Unassigned.
  assignedTo: Assignee | null;
  // Oldest first.
  replies: TicketReply[];
};

// One ticket with its email text. Rejects with a 404 AxiosError when it does not exist.
export async function fetchTicket(id: string, signal: AbortSignal): Promise<TicketDetail> {
  const { data } = await api.get<{ ticket: TicketDetail }>(
    `/tickets/${encodeURIComponent(id)}`,
    { signal },
  );
  return data.ticket;
}

// Use with useQuery. Covered by invalidating ["tickets"].
export const ticketQuery = (id: string) =>
  queryOptions({
    queryKey: ["tickets", "detail", id],
    queryFn: ({ signal }) => fetchTicket(id, signal),
  });

// GET /api/tickets/assignees: the admins and agents a ticket can be assigned to, by name.
export async function fetchAssignees(signal: AbortSignal): Promise<Assignee[]> {
  const { data } = await api.get<{ assignees: Assignee[] }>("/tickets/assignees", { signal });
  return data.assignees;
}

// Use with useQuery. Under ["users"], so creating or deleting a user refreshes it.
export const assigneesQuery = queryOptions({
  queryKey: ["users", "assignees"],
  queryFn: ({ signal }) => fetchAssignees(signal),
});

// Keep in sync with updateTicketSchema in server/src/modules/tickets/tickets.schema.ts.
// Changes any of status, category and assignee (null = unassign); at least one is needed.
// category null = None (Uncategorized).
export const updateTicketSchema = z
  .object({
    status: z.enum(EDITABLE_STATUSES, { error: "Unknown status." }).optional(),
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

export type UpdateTicketValues = z.infer<typeof updateTicketSchema>;

// PATCH /api/tickets/:id: changes the status, category and / or assignee. Returns the updated
// ticket, which is Open again when an admin assigned a Resolved or Closed one to someone. Rejects
// with 400 when the agent no longer exists, or when the assignee of a Resolved or Closed ticket
// can't be changed (see assigneeFieldError).
export async function updateTicket(id: string, values: UpdateTicketValues): Promise<TicketDetail> {
  const { data } = await api.patch<{ ticket: TicketDetail }>(
    `/tickets/${encodeURIComponent(id)}`,
    values,
  );
  return data.ticket;
}

// The server's message when updateTicket failed because of the assignee (400 with
// fields.assignedToId); undefined for any other failure.
export function assigneeFieldError(error: unknown): string | undefined {
  if (!isAxiosError<{ fields?: { assignedToId?: string } }>(error)) return undefined;
  return error.response?.status === 400 ? error.response.data?.fields?.assignedToId : undefined;
}

// DELETE /api/tickets/:id: soft-deletes the ticket (admins only), so it leaves the lists and the
// dashboard numbers. One that is already gone (404) counts as deleted.
export async function deleteTicket(id: string) {
  await ignoreNotFound(api.delete(`/tickets/${encodeURIComponent(id)}`));
}

// Waits for `request`; a 404 counts as success (someone else already did it).
async function ignoreNotFound(request: Promise<unknown>) {
  try {
    await request;
  } catch (error) {
    if (!isAxiosError(error) || error.response?.status !== 404) throw error;
  }
}

// One row of GET /api/tickets/deleted (admins only).
export type DeletedTicket = Ticket & { deletedAt: string };
export type DeletedTicketPage = { tickets: DeletedTicket[]; total: number };

// Use with useQuery. One page of the deleted tickets, the last deleted first. Under ["tickets"],
// so deleting or restoring a ticket refreshes it.
export const deletedTicketsQuery = (page: number) =>
  queryOptions({
    queryKey: ["tickets", "deleted", page],
    queryFn: async ({ signal }) => {
      const params = { page, pageSize: DEFAULT_PAGE_SIZE };
      const { data } = await api.get<DeletedTicketPage>("/tickets/deleted", { params, signal });
      return data;
    },
    placeholderData: keepPreviousData,
  });

// POST /api/tickets/:id/restore: undoes a delete (admins only). One that is already restored
// (404) counts as done. Invalidate ["tickets"] afterwards.
export async function restoreTicket(id: number) {
  await ignoreNotFound(api.post(`/tickets/${id}/restore`));
}

// Keep in sync with createReplySchema in server/src/modules/tickets/tickets.schema.ts.
export const createReplySchema = z.object({
  body: z
    .string({ error: "Write a reply." })
    .trim()
    .min(1, { error: "Write a reply." })
    .max(10_000, { error: "Reply must be at most 10,000 characters." }),
});

export type CreateReplyValues = z.infer<typeof createReplySchema>;

// POST /api/tickets/:id/replies: saves a reply (not emailed yet) and returns the ticket with
// its thread. Invalidate ["tickets"] afterwards.
export async function addReply(id: string, values: CreateReplyValues): Promise<TicketDetail> {
  const { data } = await api.post<{ ticket: TicketDetail }>(
    `/tickets/${encodeURIComponent(id)}/replies`,
    values,
  );
  return data.ticket;
}

// True when polishing or summarizing failed because the AI's daily limit is reached (503 with
// code "daily_limit", see server/src/lib/ai.ts), so trying again in a minute won't help.
export function isDailyAiLimit(error: unknown) {
  return (
    isAxiosError<{ code?: unknown }>(error) && error.response?.data?.code === "daily_limit"
  );
}

// POST /api/tickets/:id/replies/polish: the AI's improved version of a draft reply (validated
// with createReplySchema; the server uses the same rules). Nothing is saved.
export async function polishReply(id: string, values: CreateReplyValues): Promise<string> {
  const { data } = await api.post<{ body: string }>(
    `/tickets/${encodeURIComponent(id)}/replies/polish`,
    values,
  );
  return data.body;
}

// POST /api/tickets/:id/summary: a new AI summary of the email and its reply thread. Nothing
// is saved, so every call writes a fresh one from the ticket as it is now.
export async function summarizeTicket(id: string): Promise<string> {
  const { data } = await api.post<{ summary: string }>(
    `/tickets/${encodeURIComponent(id)}/summary`,
  );
  return data.summary;
}
