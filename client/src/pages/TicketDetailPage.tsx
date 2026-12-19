import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { ArrowLeft, CircleAlert } from "lucide-react";
import { useEffect, useId } from "react";
import { Link, useLocation, useParams } from "react-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { DeleteTicketDialog } from "../components/DeleteTicketDialog";
import { ReplyForm, TicketReplies } from "../components/TicketReplies";
import { TicketSummary } from "../components/TicketSummary";
import { authClient } from "../lib/auth-client";
import { Role } from "../lib/role";
import {
  assigneeFieldError,
  assigneesQuery,
  TICKET_CATEGORY_LABELS,
  TicketCategory,
  type TicketDetail,
  EDITABLE_STATUSES,
  isAssignmentLocked,
  ticketQuery,
  type UpdateTicketValues,
  updateTicket,
  updateTicketSchema,
} from "../lib/tickets";

// /tickets/:id: one ticket with its email. Opened by clicking a subject on the Tickets page.
export function TicketDetailPage() {
  const { id = "" } = useParams();
  const { data: ticket, isPending, isError, error } = useQuery(ticketQuery(id));
  const notFound = isError && isAxiosError(error) && error.response?.status === 404;

  return (
    <div>
      <BackLink />
      <div className="mt-4">
        {isPending ? (
          <TicketSkeleton />
        ) : isError ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>
              {notFound ? "Ticket not found." : "Could not load the ticket. Please try again."}
            </AlertDescription>
          </Alert>
        ) : (
          // Keyed: going straight to another ticket (e.g. from the bell) starts with an empty
          // reply box, so a draft can't be sent to the wrong student.
          <TicketView key={ticket.id} ticket={ticket} />
        )}
      </div>
    </div>
  );
}

// The lists a ticket can be opened from: path plus search, e.g. "/my-tickets?page=2".
const LIST_PATH = /^\/(my-)?tickets(\?|$)/;

// The list to go back to (Tickets or My tickets), with the filters, sort and page it had when the
// subject was clicked. Anything else in the state goes back to /tickets.
function useListPath() {
  const { state } = useLocation();
  const from =
    state && typeof state === "object" && "from" in state && typeof state.from === "string"
      ? state.from
      : "";
  return LIST_PATH.test(from) ? from : "/tickets";
}

function BackLink() {
  return (
    <Link
      to={useListPath()}
      className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-2" })}
    >
      <ArrowLeft aria-hidden />
      Back to tickets
    </Link>
  );
}

// Two columns on wide screens: the ticket and its email on the left, the fields an agent
// changes (status, category, assignee) on the right. They stack on narrow screens.
function TicketView({ ticket }: { ticket: TicketDetail }) {
  const { data: session } = authClient.useSession();
  const listPath = useListPath();
  return (
    <article
      aria-labelledby="ticket-subject"
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start"
    >
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">Ticket #{ticket.id}</p>
        <h1 id="ticket-subject" className="mt-1 text-2xl font-extrabold tracking-tight break-words">
          {ticket.subject}
        </h1>

        <dl className="mt-6 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-[max-content_1fr]">
          <dt className="text-muted-foreground">From</dt>
          <dd className="break-words">
            {ticket.studentName ? (
              <>
                {ticket.studentName}{" "}
                <span className="text-muted-foreground">&lt;{ticket.studentEmail}&gt;</span>
              </>
            ) : (
              ticket.studentEmail
            )}
          </dd>
          <dt className="text-muted-foreground">Received</dt>
          <dd>{new Date(ticket.createdAt).toLocaleString()}</dd>
          <dt className="text-muted-foreground">Last updated</dt>
          <dd>{new Date(ticket.updatedAt).toLocaleString()}</dd>
        </dl>

        {/* The student's email, set like a letter (serif, readable line length) on the
            student's tint, like the student's own replies in the thread. */}
        <Card className="mt-6 bg-student">
          <CardHeader>
            <CardTitle>Email</CardTitle>
          </CardHeader>
          <CardContent>
            {ticket.body ? (
              // Plain text from the email, shown as text (never as HTML).
              <p className="max-w-[68ch] font-letter text-[0.95rem] leading-7 whitespace-pre-wrap break-words">
                {ticket.body}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">This email has no text.</p>
            )}
          </CardContent>
        </Card>

        {/* A new reply or change moves updatedAt, which clears the old summary. */}
        <TicketSummary key={ticket.updatedAt} ticketId={ticket.id} />

        <TicketReplies
          replies={ticket.replies}
          student={ticket.studentName ?? ticket.studentEmail}
        />
        <ReplyForm ticketId={ticket.id} />
      </div>

      <section aria-labelledby="ticket-properties">
        <Card>
          <CardHeader>
            <CardTitle id="ticket-properties">Properties</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm">
              <div className="grid gap-1.5">
                <dt id="ticket-status" className="text-muted-foreground">
                  Status
                </dt>
                <dd>
                  <StatusSelect ticket={ticket} />
                </dd>
              </div>
              <div className="grid gap-1.5">
                <dt id="ticket-category" className="text-muted-foreground">
                  Category
                </dt>
                <dd>
                  <CategorySelect ticket={ticket} />
                </dd>
              </div>
              <div className="grid gap-1.5">
                <dt id="ticket-assignee" className="text-muted-foreground">
                  Assigned to
                </dt>
                <dd>
                  <AssigneeSelect ticket={ticket} />
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
        {/* Admins only; the API refuses agents too. */}
        {session?.user.role === Role.Admin && (
          <DeleteTicketDialog ticket={ticket} listPath={listPath} />
        )}
      </section>
    </article>
  );
}

// Saves a change to the ticket (PATCH /api/tickets/:id), then shows the saved ticket and
// refreshes the ticket list. Each select has its own, so an error shows next to its field.
function useUpdateTicket(ticket: TicketDetail) {
  const queryClient = useQueryClient();
  const id = String(ticket.id);
  const mutation = useMutation({
    mutationFn: (values: UpdateTicketValues) => updateTicket(id, values),
    onSuccess: async (updated) => {
      queryClient.setQueryData(ticketQuery(id).queryKey, updated);
      await queryClient.invalidateQueries({ queryKey: ["tickets"] });
    },
    // The server refused the assignee: this page is out of date, e.g. someone closed the ticket.
    // Returned, so the mutation stays pending (the select disabled) until the ticket is fresh.
    onError: (error) =>
      assigneeFieldError(error)
        ? queryClient.invalidateQueries({ queryKey: ["tickets"] })
        : undefined,
  });
  // Validates the change before sending it; an invalid value is ignored.
  function save(values: Record<string, unknown>) {
    const parsed = updateTicketSchema.safeParse(values);
    if (parsed.success) mutation.mutate(parsed.data);
  }
  const { isPending, isError, error, reset } = mutation;
  return { save, isPending, isError, error, reset };
}

type SelectItemOption = { value: string | null; label: string; disabled?: boolean };

// A select in the details list, labelled by its <dt>. Saves as soon as a value is picked;
// picking the current value does nothing.
function TicketFieldSelect({
  labelId,
  items,
  value,
  disabled,
  onChange,
  errors,
  hint,
}: {
  labelId: string;
  items: SelectItemOption[];
  value: string | null;
  disabled: boolean;
  onChange: (value: string | null) => void;
  // Messages to show under the select, e.g. a failed save.
  errors: (string | false)[];
  // Shown under the select, e.g. why it is disabled.
  hint?: string;
}) {
  const hintId = useId();
  return (
    <div>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => {
          const nextValue = (next as string | null) ?? null;
          if (nextValue !== value) onChange(nextValue);
        }}
        disabled={disabled}
      >
        <SelectTrigger
          aria-labelledby={labelId}
          aria-describedby={hint ? hintId : undefined}
          className="w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value ?? "none"} value={item.value} disabled={item.disabled}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {errors.filter(Boolean).map((message) => (
        <Alert key={String(message)} variant="destructive" className="mt-2">
          <CircleAlert />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ))}
    </div>
  );
}

const STATUS_ITEMS: SelectItemOption[] = EDITABLE_STATUSES.map((status) => ({
  value: status,
  label: status,
}));

// "None" first: no category (the list shows it as Uncategorized).
const CATEGORY_ITEMS: SelectItemOption[] = [
  { value: null, label: "None" },
  ...Object.values(TicketCategory).map((category) => ({
    value: category,
    label: TICKET_CATEGORY_LABELS[category],
  })),
];

// Open / Resolved / Closed. Any admin or agent can change it. A ticket auto-resolve is still
// working on (New / Processing) shows that status first, as an option that can't be picked.
function StatusSelect({ ticket }: { ticket: TicketDetail }) {
  const update = useUpdateTicket(ticket);
  const editable = (EDITABLE_STATUSES as readonly string[]).includes(ticket.status);
  const items = editable
    ? STATUS_ITEMS
    : [{ value: ticket.status, label: ticket.status, disabled: true }, ...STATUS_ITEMS];
  return (
    <TicketFieldSelect
      labelId="ticket-status"
      items={items}
      value={ticket.status}
      disabled={update.isPending}
      onChange={(status) => update.save({ status })}
      errors={[update.isError && "Could not change the status. Please try again."]}
    />
  );
}

// The sender's category (or None yet); an admin or agent can change it, or set it back to
// None (Uncategorized).
function CategorySelect({ ticket }: { ticket: TicketDetail }) {
  const update = useUpdateTicket(ticket);
  return (
    <TicketFieldSelect
      labelId="ticket-category"
      items={CATEGORY_ITEMS}
      value={ticket.category}
      disabled={update.isPending}
      onChange={(category) => update.save({ category })}
      errors={[update.isError && "Could not change the category. Please try again."]}
    />
  );
}

// An admin or agent, or Unassigned. Any admin or agent can (re)assign any ticket. A Resolved or
// Closed one is locked for agents until it is reopened; an admin can assign it to someone, which
// reopens it, but not unassign it.
function AssigneeSelect({ ticket }: { ticket: TicketDetail }) {
  const update = useUpdateTicket(ticket);
  const assignees = useQuery(assigneesQuery);
  const { data: session } = authClient.useSession();
  const isAdmin = session?.user.role === Role.Admin;
  const locked = isAssignmentLocked(ticket.status);

  // Once the ticket is reopened, an earlier "Reopen it first" no longer applies.
  const { reset } = update;
  useEffect(() => {
    if (!locked) reset();
  }, [locked, reset]);

  // "Unassigned" first, then everyone by name. The current assignee is always an option, so
  // their name shows while the list loads.
  const people = assignees.data ?? [];
  const current = ticket.assignedTo;
  const items: SelectItemOption[] = [
    { value: null, label: "Unassigned", disabled: locked },
    ...(current && !people.some((person) => person.id === current.id) ? [current] : []),
    ...people,
  ].map((item) => ("id" in item ? { value: item.id, label: item.name } : item));

  return (
    <TicketFieldSelect
      labelId="ticket-assignee"
      items={items}
      value={current?.id ?? null}
      disabled={(locked && !isAdmin) || assignees.isPending || update.isPending}
      onChange={(assignedToId) => update.save({ assignedToId })}
      hint={
        !locked
          ? undefined
          : isAdmin
            ? "Assigning it to someone else reopens the ticket."
            : "Reopen to reassign."
      }
      errors={[
        assignees.isError && "Could not load the agents. Please try again.",
        update.isError &&
          (assigneeFieldError(update.error) ?? "Could not assign the ticket. Please try again."),
      ]}
    />
  );
}

function TicketSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading ticket"
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start"
    >
      <div>
        <Skeleton className="h-4 w-20" />
        <Skeleton className="mt-2 h-8 w-2/3" />
        <Skeleton className="mt-6 h-4 w-64" />
        <Skeleton className="mt-3 h-4 w-48" />
        <Skeleton className="mt-3 h-4 w-48" />
        <Skeleton className="mt-6 h-40 w-full" />
        <Skeleton className="mt-8 h-6 w-28" />
        <Skeleton className="mt-3 h-24 w-full" />
        <Skeleton className="mt-6 h-28 w-full" />
      </div>
      <div className="grid gap-4 rounded-xl border p-4">
        <Skeleton className="h-5 w-24" />
        {[0, 1, 2].map((field) => (
          <div key={field} className="grid gap-1.5">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-8 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
