import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { ArrowLeft, CircleAlert } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useParams } from "react-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  addReply,
  assigneesQuery,
  type CreateReplyValues,
  createReplySchema,
  TICKET_CATEGORY_LABELS,
  TicketCategory,
  type TicketDetail,
  type TicketReply,
  TicketStatus,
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

// Two columns on wide screens: the ticket and its email on the left, the fields an agent
// changes (status, category, assignee) on the right. They stack on narrow screens.
function TicketView({ ticket }: { ticket: TicketDetail }) {
  return (
    <article
      aria-labelledby="ticket-subject"
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start"
    >
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">Ticket #{ticket.id}</p>
        <h1 id="ticket-subject" className="mt-1 text-2xl font-semibold break-words">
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

        <Replies replies={ticket.replies} />
        <ReplyForm ticket={ticket} />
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
  });
  // Validates the change before sending it; an invalid value is ignored.
  function save(values: Record<string, unknown>) {
    const parsed = updateTicketSchema.safeParse(values);
    if (parsed.success) mutation.mutate(parsed.data);
  }
  return { save, isPending: mutation.isPending, isError: mutation.isError };
}

type SelectItemOption = { value: string | null; label: string };

// A select in the details list, labelled by its <dt>. Saves as soon as a value is picked;
// picking the current value does nothing.
function TicketFieldSelect({
  labelId,
  items,
  value,
  disabled,
  onChange,
  errors,
}: {
  labelId: string;
  items: SelectItemOption[];
  value: string | null;
  disabled: boolean;
  onChange: (value: string | null) => void;
  // Messages to show under the select, e.g. a failed save.
  errors: (string | false)[];
}) {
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
        <SelectTrigger aria-labelledby={labelId} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value ?? "none"} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {errors.filter(Boolean).map((message) => (
        <Alert key={String(message)} variant="destructive" className="mt-2">
          <CircleAlert />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ))}
    </div>
  );
}

const STATUS_ITEMS: SelectItemOption[] = Object.values(TicketStatus).map((status) => ({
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

// Open / Resolved / Closed. Any admin or agent can change it.
function StatusSelect({ ticket }: { ticket: TicketDetail }) {
  const update = useUpdateTicket(ticket);
  return (
    <TicketFieldSelect
      labelId="ticket-status"
      items={STATUS_ITEMS}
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

// An admin or agent, or Unassigned. Any admin or agent can (re)assign any ticket.
function AssigneeSelect({ ticket }: { ticket: TicketDetail }) {
  const update = useUpdateTicket(ticket);
  const assignees = useQuery(assigneesQuery);

  // "Unassigned" first, then everyone by name. The current assignee is always an option, so
  // their name shows while the list loads.
  const people = assignees.data ?? [];
  const current = ticket.assignedTo;
  const items: SelectItemOption[] = [
    { value: null, label: "Unassigned" },
    ...(current && !people.some((person) => person.id === current.id) ? [current] : []),
    ...people,
  ].map((item) => ("id" in item ? { value: item.id, label: item.name } : item));

  return (
    <TicketFieldSelect
      labelId="ticket-assignee"
      items={items}
      value={current?.id ?? null}
      disabled={assignees.isPending || update.isPending}
      onChange={(assignedToId) => update.save({ assignedToId })}
      errors={[
        assignees.isError && "Could not load the agents. Please try again.",
        update.isError && "Could not assign the ticket. Please try again.",
      ]}
    />
  );
}

// The thread under the email: every reply, oldest first.
function Replies({ replies }: { replies: TicketReply[] }) {
  return (
    <section aria-labelledby="ticket-replies" className="mt-8">
      <h2 id="ticket-replies" className="text-lg font-semibold">
        Replies ({replies.length})
      </h2>
      {replies.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No replies yet.</p>
      ) : (
        <ol className="mt-3 grid gap-3">
          {replies.map((reply) => (
            <li key={reply.id}>
              <Card size="sm">
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
                    <span>{reply.author?.name ?? "Deleted user"}</span>
                    <time
                      dateTime={reply.createdAt}
                      className="font-normal text-muted-foreground"
                    >
                      {new Date(reply.createdAt).toLocaleString()}
                    </time>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {/* Shown as text (never as HTML). */}
                  <p className="text-sm whitespace-pre-wrap break-words">{reply.body}</p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// Writes a new reply (POST /api/tickets/:id/replies). The reply is saved on the ticket;
// emailing it comes with the email service.
function ReplyForm({ ticket }: { ticket: TicketDetail }) {
  const queryClient = useQueryClient();
  const id = String(ticket.id);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createReplySchema),
    // Not onTouched: leaving the empty box should not show an error.
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: { body: "" },
  });
  const mutation = useMutation({
    mutationFn: (values: CreateReplyValues) => addReply(id, values),
    onSuccess: async (updated) => {
      queryClient.setQueryData(ticketQuery(id).queryKey, updated);
      reset();
      await queryClient.invalidateQueries({ queryKey: ["tickets"] });
    },
  });

  return (
    <form
      onSubmit={handleSubmit((values) => mutation.mutate(values))}
      noValidate
      className="mt-6 grid gap-3"
    >
      <Field data-invalid={!!errors.body}>
        <FieldLabel htmlFor="reply-body">Your reply</FieldLabel>
        <Textarea
          id="reply-body"
          rows={5}
          className="min-h-28"
          aria-invalid={!!errors.body}
          aria-describedby={errors.body ? "reply-body-error" : undefined}
          {...register("body")}
        />
        <FieldError id="reply-body-error" errors={[errors.body]} />
      </Field>
      {mutation.isError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>Could not send the reply. Please try again.</AlertDescription>
        </Alert>
      )}
      <div>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Sending..." : "Send reply"}
        </Button>
      </div>
    </form>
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
