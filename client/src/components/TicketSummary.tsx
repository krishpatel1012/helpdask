import { useMutation } from "@tanstack/react-query";
import { CircleAlert, Sparkles } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { isDailyAiLimit, summarizeTicket } from "../lib/tickets";

// The "Summarize" button under the email on the ticket detail page (pages/TicketDetailPage.tsx).
// Each click asks the AI for a new summary of the email and its replies; nothing is saved.
// The page remounts it when the ticket changes, so an old summary doesn't stay on screen.
export function TicketSummary({ ticketId }: { ticketId: number }) {
  const summary = useMutation({ mutationFn: () => summarizeTicket(String(ticketId)) });

  return (
    <section aria-label="Summary" className="mt-4 grid gap-3">
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={summary.isPending}
          onClick={() => summary.mutate()}
        >
          <Sparkles />
          {summary.isPending ? "Summarizing..." : "Summarize"}
        </Button>
      </div>
      {summary.isPending ? (
        <div role="status" aria-label="Loading summary" className="grid gap-2 rounded-xl border p-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : summary.isError ? (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>
            {/* Keep in sync with AI_DAILY_LIMIT_SUMMARY and AI_BUSY_SUMMARY in server/src/lib/ai.ts. */}
            {isDailyAiLimit(summary.error)
              ? "The daily AI limit has been reached. Try again later."
              : "The AI is busy right now. Try again in a minute."}
          </AlertDescription>
        </Alert>
      ) : summary.isSuccess ? (
        <Card size="sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Sparkles aria-hidden className="size-4" />
              Summary
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Shown as text (never as HTML). */}
            <p className="text-sm whitespace-pre-wrap break-words">{summary.data}</p>
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}
