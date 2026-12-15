import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { ArrowLeft, CircleAlert } from "lucide-react";
import { Link, useLocation, useParams } from "react-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import {
  type AssignTicketValues,
  assigneesQuery,
  assignTicket,
  assignTicketSchema,
  TICKET_CATEGORY_LABELS,
  TICKET_STATUS_BADGE,
  type TicketDetail,
  ticketQuery,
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
          <TicketView ticket={ticket} />
        )}
      </div>
    </div>
  );
}

// Back to the list, with the filters, sort and page it had when the subject was clicked.
function BackLink() {
  const { state } = useLocation();
  const from =
    state && typeof state === "object" && "from" in state && typeof state.from === "string"
      ? state.from
      : "";
  return (
    <Link
      to={`/tickets${from}`}
      className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-2" })}
    >
      <ArrowLeft aria-hidden />
      Back to tickets
    </Link>
  );
}

function TicketView({ ticket }: { ticket: TicketDetail }) {
  return (
    <article aria-labelledby="ticket-subject">
      <p className="text-sm text-muted-foreground">Ticket #{ticket.id}</p>
      <h1 id="ticket-subject" className="mt-1 text-2xl font-semibold break-words">
        {ticket.subject}
      </h1>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge variant={TICKET_STATUS_BADGE[ticket.status]}>{ticket.status}</Badge>
        {/* Chosen by the sender (inbound email `category`); null until then or the AI sets it. */}
        {ticket.category ? (
          <Badge variant="outline">{TICKET_CATEGORY_LABELS[ticket.category]}</Badge>
        ) : (
          <span className="text-sm text-muted-foreground">Uncategorized</span>
        )}
      </div>

      <dl className="mt-6 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-[max-content_1fr]">
        <dt className="text-muted-foreground">From</dt>
        <dd>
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
        <dt id="ticket-assignee" className="self-center text-muted-foreground">
          Assigned to
        </dt>
        <dd>
          <AssigneeSelect ticket={ticket} />
        </dd>
      </dl>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Email</CardTitle>
        </CardHeader>
        <CardContent>
          {ticket.body ? (
            // Plain text from the email, shown as text (never as HTML).
            <p className="text-sm whitespace-pre-wrap break-words">{ticket.body}</p>
          ) : (
            <p className="text-sm text-muted-foreground">This email has no text.</p>
          )}
        </CardContent>
      </Card>
    </article>
  );
}

// Assigns the ticket to an admin or agent, or back to Unassigned; saves as soon as one is
// picked. Any admin or agent can (re)assign any ticket.
function AssigneeSelect({ ticket }: { ticket: TicketDetail }) {
  const queryClient = useQueryClient();
  const id = String(ticket.id);
  const assignees = useQuery(assigneesQuery);
  const mutation = useMutation({
    mutationFn: (values: AssignTicketValues) => assignTicket(id, values),
    onSuccess: async (updated) => {
      queryClient.setQueryData(ticketQuery(id).queryKey, updated);
      await queryClient.invalidateQueries({ queryKey: ["tickets"] });
    },
  });

  // "Unassigned" first, then everyone by name. The current assignee is always an option, so
  // their name shows while the list loads.
  const people = assignees.data ?? [];
  const current = ticket.assignedTo;
  const items = [
    { value: null, label: "Unassigned" },
    ...(current && !people.some((person) => person.id === current.id) ? [current] : []),
    ...people,
  ].map((item) => ("id" in item ? { value: item.id, label: item.name } : item));

  function onValueChange(value: unknown) {
    const parsed = assignTicketSchema.safeParse({ assignedToId: value ?? null });
    if (parsed.success && parsed.data.assignedToId !== (current?.id ?? null)) {
      mutation.mutate(parsed.data);
    }
  }

  return (
    <div>
      <Select
        items={items}
        value={current?.id ?? null}
        onValueChange={onValueChange}
        disabled={assignees.isPending || mutation.isPending}
      >
        <SelectTrigger aria-labelledby="ticket-assignee" className="w-56">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value ?? "unassigned"} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {assignees.isError && (
        <Alert variant="destructive" className="mt-2">
          <CircleAlert />
          <AlertDescription>Could not load the agents. Please try again.</AlertDescription>
        </Alert>
      )}
      {mutation.isError && (
        <Alert variant="destructive" className="mt-2">
          <CircleAlert />
          <AlertDescription>Could not assign the ticket. Please try again.</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function TicketSkeleton() {
  return (
    <div role="status" aria-label="Loading ticket">
      <Skeleton className="h-4 w-20" />
      <Skeleton className="mt-2 h-8 w-2/3" />
      <div className="mt-3 flex gap-2">
        <Skeleton className="h-5 w-14" />
        <Skeleton className="h-5 w-28" />
      </div>
      <Skeleton className="mt-6 h-4 w-64" />
      <Skeleton className="mt-3 h-4 w-48" />
      <Skeleton className="mt-6 h-40 w-full" />
    </div>
  );
}
