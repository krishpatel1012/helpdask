import { useQuery } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { dashboardQuery, formatDuration } from "../lib/dashboard";

// One panel split into cells (1px gaps over the border colour draw the dividers at any width).
// The open tickets lead, wider and larger: they are the queue agents work from.
const PANEL =
  "grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]";

// The ticket numbers at the top of the home page.
export function DashboardStats() {
  const { data, isPending, isError } = useQuery(dashboardQuery);

  if (isPending) {
    return (
      <div role="status" aria-label="Loading the dashboard" className={PANEL}>
        {[0, 1, 2, 3].map((cell) => (
          <div key={cell} className="grid gap-3 bg-card p-5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className={cell === 0 ? "h-12 w-20" : "h-8 w-16"} />
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertDescription>Could not load the dashboard. Please try again.</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className={PANEL}>
      <Stat
        label="Open tickets"
        value={data.openTickets.toLocaleString()}
        lead
        dot="bg-status-open"
        footer={
          <Link
            to="/tickets?status=Open"
            className="font-medium text-primary hover:underline"
          >
            View open tickets
          </Link>
        }
      />
      <Stat label="Total tickets" value={data.totalTickets.toLocaleString()} />
      <Stat
        label="Resolved automatically"
        value={data.resolvedByAi.toLocaleString()}
        footer={
          <>
            <div>{data.resolvedByAiPercent}% of all tickets</div>
            <Link
              to="/tickets?resolvedBy=ai"
              className="mt-1 inline-block font-medium text-primary hover:underline"
            >
              View tickets resolved automatically
            </Link>
          </>
        }
      />
      <Stat
        label="Average resolution time"
        value={formatDuration(data.averageResolutionSeconds)}
      />
    </div>
  );
}

// One cell: label, number (the only <p>, so tests can read it) and an optional line under it.
function Stat({
  label,
  value,
  lead = false,
  dot,
  footer,
}: {
  label: string;
  value: string;
  lead?: boolean;
  // Colour class of a status dot before the label.
  dot?: string;
  footer?: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-col bg-card p-5">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        {dot && <span aria-hidden className={`size-2 rounded-full ${dot}`} />}
        {label}
      </div>
      <p
        className={
          lead
            ? "mt-2 text-5xl font-semibold tracking-tight tabular-nums"
            : "mt-2 text-3xl font-semibold tracking-tight tabular-nums"
        }
      >
        {value}
      </p>
      {footer && <div className="mt-auto pt-3 text-sm text-muted-foreground">{footer}</div>}
    </div>
  );
}
