import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Sparkles } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import {
  addReply,
  type CreateReplyValues,
  createReplySchema,
  isDailyAiLimit,
  polishReply,
  type TicketReply,
  ticketQuery,
} from "../lib/tickets";
import { Avatar } from "./Avatar";

// The reply thread and the reply form on the ticket detail page (pages/TicketDetailPage.tsx).

// The thread under the email: every message, oldest first. `student` is the name (or email)
// shown on the student's own messages.
export function TicketReplies({ replies, student }: { replies: TicketReply[]; student: string }) {
  return (
    <section aria-labelledby="ticket-replies" className="mt-8">
      <h2 id="ticket-replies" className="text-lg font-semibold">
        Replies ({replies.length})
      </h2>
      {replies.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No replies yet.</p>
      ) : (
        // A timeline: a rule down the left, a marker per message. The student's messages
        // have a hollow marker and their tint; ours a filled indigo one.
        <ol className="mt-4 ml-1.5 grid gap-4 border-l-2 border-muted-foreground/25 pl-5">
          {replies.map((reply) => (
            <li key={reply.id} className="relative">
              <span
                aria-hidden
                className={
                  reply.fromStudent
                    ? "absolute top-4 -left-[1.6rem] size-2.5 rounded-full border-2 border-muted-foreground bg-background"
                    : "absolute top-4 -left-[1.6rem] size-2.5 rounded-full bg-primary ring-4 ring-background"
                }
              />
              <Card size="sm" className={reply.fromStudent ? "bg-student" : undefined}>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
                    {reply.fromStudent ? (
                      <span className="flex items-center gap-2">
                        {student}
                        <Badge variant="outline">Student</Badge>
                      </span>
                    ) : reply.fromAi ? (
                      <span className="flex items-center gap-2">
                        Learnwell Support
                        <Badge variant="outline">Automatic</Badge>
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        {reply.author && (
                          <Avatar
                            name={reply.author.name}
                            image={reply.author.image}
                            className="size-7 text-xs"
                          />
                        )}
                        {reply.author?.name ?? "Deleted user"}
                      </span>
                    )}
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
                  <p className="max-w-[68ch] font-letter text-[0.95rem] leading-7 whitespace-pre-wrap break-words">
                    {reply.body}
                  </p>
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
    control,
    handleSubmit,
    reset,
    setValue,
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
  // The AI rewrites the draft in the box; the agent reads it and sends it (or edits it first).
  const polish = useMutation({
    mutationFn: (values: CreateReplyValues) => polishReply(id, values),
    onSuccess: (polished) => {
      setValue("body", polished, { shouldValidate: true, shouldDirty: true });
    },
  });
  const busy = mutation.isPending || polish.isPending;
  // Nothing to polish or send until the box has some text (spaces and new lines don't count).
  const isEmpty = !useWatch({ control, name: "body" }).trim();

  return (
    <form
      onSubmit={handleSubmit((values) => {
        polish.reset();
        mutation.mutate(values);
      })}
      noValidate
      className="mt-6 grid gap-3"
    >
      <Field data-invalid={!!errors.body}>
        <FieldLabel htmlFor="reply-body">Your reply</FieldLabel>
        <Textarea
          id="reply-body"
          rows={5}
          // Serif like the thread: the draft reads as the message the student will get.
          className="min-h-28 font-letter text-[0.95rem] leading-7"
          readOnly={polish.isPending}
          aria-invalid={!!errors.body}
          aria-describedby={errors.body ? "reply-body-error" : undefined}
          {...register("body")}
        />
        <FieldError id="reply-body-error" errors={[errors.body]} />
      </Field>
      {polish.isError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>
            {/* Keep in sync with AI_DAILY_LIMIT_POLISH and AI_BUSY_POLISH in server/src/lib/ai.ts. */}
            {isDailyAiLimit(polish.error)
              ? "The daily AI limit has been reached. Try again later, or send your reply as it is."
              : "The AI is busy right now. Try again in a minute, or send your reply as it is."}
          </AlertDescription>
        </Alert>
      )}
      {mutation.isError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>Could not send the reply. Please try again.</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy || isEmpty}
          onClick={handleSubmit((values) => {
            mutation.reset();
            polish.mutate(values);
          })}
        >
          <Sparkles />
          {polish.isPending ? "Polishing..." : "Polish"}
        </Button>
        <Button type="submit" disabled={busy || isEmpty}>
          {mutation.isPending ? "Sending..." : "Send reply"}
        </Button>
      </div>
    </form>
  );
}
