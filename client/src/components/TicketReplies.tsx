import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { useForm } from "react-hook-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import {
  addReply,
  type CreateReplyValues,
  createReplySchema,
  type TicketReply,
  ticketQuery,
} from "../lib/tickets";

// The reply thread and the reply form on the ticket detail page (pages/TicketDetailPage.tsx).

// The thread under the email: every reply, oldest first.
export function TicketReplies({ replies }: { replies: TicketReply[] }) {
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
export function ReplyForm({ ticketId }: { ticketId: number }) {
  const queryClient = useQueryClient();
  const id = String(ticketId);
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
