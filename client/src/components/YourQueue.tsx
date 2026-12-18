import { useQuery } from "@tanstack/react-query";
import { CheckCheck, ChevronRight, CircleAlert, ListTodo } from "lucide-react";
import { Link } from "react-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDuration } from "../lib/dashboard";
import {
  type Ticket,
  TICKET_CATEGORY_LABELS,
  type TicketListParams,
  ticketsQuery,
} from "../lib/tickets";

// How many of your tickets the home page shows; the rest are one click away on My tickets.
export const QUEUE_SIZE = 5;

// Your open tickets, the ones waiting longest first: what to work on next.
export const QUEUE_PARAMS: TicketListParams = {
  assignedTo: "me",
  status: "Open",
  sortBy: "createdAt",
  sortOrder: "asc",
  page: 1,
  pageSize: QUEUE_SIZE,
};

// My open tickets on the My tickets page, in the same order as here.
const ALL_MINE = "/my-tickets?status=Open&sortBy=createdAt&sortOrder=asc";

const DAY_SECONDS = 24 * 60 * 60;

// Seconds since `iso`, never negative (the browser's clock can be behind the server's).
function secondsSince(iso: string, now: number) {
  return Math.max(0, (now - new Date(iso).getTime()) / 1000);
}

// The home page's main panel: the open tickets assigned to the logged-in user.
export function YourQueue() {
  const { data, isPending, isError } = useQuery(ticketsQuery(QUEUE_PARAMS));
  const now = Date.now();

  return (
    <section
      aria-labelledby="queue-heading"
      className="flex flex-col overflow-hidden rounded-xl border bg-card"
    >
      <header className="flex items-center gap-3 px-5 pt-5 pb-4">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"
        >
          <ListTodo className="size-5" />
        </span>
        <h2 id="queue-heading" className="text-lg font-extrabold tracking-tight">
          Your queue
        </h2>
        {data && data.total > 0 && (
          <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground tabular-nums">
            {data.total.toLocaleString()}
            <span className="sr-only"> open</span>
          </span>
        )}
        {data && data.total > 0 && (
          <Link
            to={ALL_MINE}
            className="ml-auto inline-flex items-center gap-0.5 rounded-md text-sm font-semibold text-primary hover:underline"
          >
            View all
            <ChevronRight aria-hidden className="size-4" />
          </Link>
        )}
      </header>

      {isPending ? (
        <ul role="status" aria-label="Loading your queue" className="grid gap-2 px-3 pb-3">
          {[0, 1, 2].map((row) => (
            <li key={row} className="flex items-center gap-3 rounded-lg px-2 py-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="grid flex-1 gap-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-40" />
              </div>
              <Skeleton className="h-6 w-24 rounded-full" />
            </li>
          ))}
        </ul>
      ) : isError ? (
        <div className="px-5 pb-5">
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>Could not load your queue. Please try again.</AlertDescription>
          </Alert>
        </div>
      ) : data.tickets.length === 0 ? (
        <CaughtUp />
      ) : (
        <ol
          aria-label="Your open tickets, waiting longest first"
          className="grid grid-cols-[minmax(0,1fr)] gap-1 px-3 pb-3"
        >
          {/* minmax(0, 1fr): a grid column otherwise grows to fit a long subject, which then
              spills out of the card instead of being cut with "...". */}
          {data.tickets.map((ticket) => (
            <QueueRow key={ticket.id} ticket={ticket} waited={secondsSince(ticket.createdAt, now)} />
          ))}
        </ol>
      )}
    </section>
  );
}

// One ticket: who sent it, what it is about, and how long it has waited. The whole row opens
// the ticket (the subject link's ::after covers it).
function QueueRow({ ticket, waited }: { ticket: Ticket; waited: number }) {
  const sender = ticket.studentName ?? ticket.studentEmail;
  // A day or more without an answer gets the amber "open" dot.
  const late = waited >= DAY_SECONDS;

  return (
    <li className="relative flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-muted focus-within:bg-muted">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-accent-foreground"
      >
        {sender.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <Link
          to={`/tickets/${ticket.id}`}
          state={{ from: "/my-tickets" }}
          title={ticket.subject}
          className="block truncate font-semibold outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {ticket.subject}
        </Link>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          <span className="truncate">{sender}</span>
          {ticket.category && (
            <Badge variant="outline" className="shrink-0">
              {TICKET_CATEGORY_LABELS[ticket.category]}
            </Badge>
          )}
        </div>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold tabular-nums">
        <span
          aria-hidden
          className={late ? "size-1.5 rounded-full bg-status-open" : "size-1.5 rounded-full bg-status-closed"}
        />
        Waiting {formatDuration(waited)}
      </span>
    </li>
  );
}

// Nothing open is assigned to the user: say so, and offer the team's open tickets.
function CaughtUp() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 pt-6 pb-10 text-center">
      <span
        aria-hidden
        className="grid size-16 place-items-center rounded-full bg-accent text-accent-foreground ring-8 ring-accent/40"
      >
        <CheckCheck className="size-7" />
      </span>
      <p className="mt-6 text-lg font-extrabold tracking-tight">You're all caught up</p>
      <p className="mt-1 text-sm text-muted-foreground">Nothing open is assigned to you.</p>
      <Link to="/tickets?status=Open" className={buttonVariants({ className: "mt-5" })}>
        Browse open tickets
      </Link>
    </div>
  );
}
