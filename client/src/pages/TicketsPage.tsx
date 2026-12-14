import { useQuery } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { type Ticket, TicketStatus, ticketsQuery } from "../lib/tickets";

const COLUMNS = ["#", "Subject", "Student", "Status", "Received"];

const STATUS_BADGE = {
  [TicketStatus.Open]: "default",
  [TicketStatus.Resolved]: "secondary",
  [TicketStatus.Closed]: "outline",
} as const;

export function TicketsPage() {
  const { data: tickets, isPending, isError } = useQuery(ticketsQuery);

  return (
    <div>
      <h1 className="text-2xl font-semibold">Tickets</h1>
      <p className="mt-1 text-sm text-muted-foreground">Support emails, newest first.</p>

      <div className="mt-6">
        {isError ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>Could not load the tickets. Please try again.</AlertDescription>
          </Alert>
        ) : tickets?.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tickets yet.</p>
        ) : (
          <Table aria-label="Tickets" aria-busy={isPending}>
            <TableHeader>
              <TableRow>
                {COLUMNS.map((column) => (
                  <TableHead key={column}>{column}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {tickets === undefined
                ? [0, 1, 2].map((row) => (
                    <TableRow key={row}>
                      {COLUMNS.map((column) => (
                        <TableCell key={column}>
                          <Skeleton className={column === "#" ? "h-4 w-8" : "h-4 w-24"} />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                : tickets.map((ticket) => <TicketRow key={ticket.id} ticket={ticket} />)}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}

function TicketRow({ ticket }: { ticket: Ticket }) {
  return (
    <TableRow>
      <TableCell className="text-muted-foreground">{ticket.id}</TableCell>
      <TableCell className="max-w-xs truncate font-medium" title={ticket.subject}>
        {ticket.subject}
      </TableCell>
      <TableCell>
        {ticket.studentName ? (
          <>
            <div>{ticket.studentName}</div>
            <div className="text-xs text-muted-foreground">{ticket.studentEmail}</div>
          </>
        ) : (
          ticket.studentEmail
        )}
      </TableCell>
      <TableCell>
        <Badge variant={STATUS_BADGE[ticket.status]}>{ticket.status}</Badge>
      </TableCell>
      <TableCell className="text-muted-foreground">
        {new Date(ticket.createdAt).toLocaleString()}
      </TableCell>
    </TableRow>
  );
}
