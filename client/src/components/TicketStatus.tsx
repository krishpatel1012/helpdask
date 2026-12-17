import { cn } from "cn";
import { TicketStatus } from "../lib/tickets";

// One colour per status (theme tokens --status-* in index.css). New and Processing share
// "pending": the automatic reply is still working on them. Full class names so Tailwind sees them.
export const STATUS_COLOR = {
  [TicketStatus.Open]: "bg-status-open",
  [TicketStatus.Resolved]: "bg-status-resolved",
  [TicketStatus.Closed]: "bg-status-closed",
  [TicketStatus.New]: "bg-status-pending",
  [TicketStatus.Processing]: "bg-status-pending",
} as const satisfies Record<TicketStatus, string>;

// The status as a coloured dot and its name. The name carries the meaning; the colour only
// helps scanning.
export function TicketStatusLabel({ status, className }: { status: TicketStatus; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm whitespace-nowrap", className)}>
      <span aria-hidden className={cn("size-2 rounded-full", STATUS_COLOR[status])} />
      {status}
    </span>
  );
}

// A coloured strip down the left edge of a ticket's row. Put it in a `relative` cell.
export function TicketStatusStrip({ status }: { status: TicketStatus }) {
  return <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", STATUS_COLOR[status])} />;
}
