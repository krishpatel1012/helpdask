import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArchiveRestore, CircleAlert } from "lucide-react";
import { Navigate, useSearchParams } from "react-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TicketStatusLabel } from "../components/TicketStatus";
import {
  DEFAULT_PAGE_SIZE,
  deletedTicketsQuery,
  parseTicketListParams,
  restoreTicket,
} from "../lib/tickets";

const COLUMNS = ["#", "Subject", "Sender", "Status", "Deleted"];

// /deleted-tickets (admins only): the soft-deleted tickets, the last deleted first. Subjects are
// not links: a deleted ticket has no page. The page number is in the URL (?page=2).
export function DeletedTicketsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { page } = parseTicketListParams(searchParams);
  const { data, isPending, isError, isPlaceholderData } = useQuery(deletedTicketsQuery(page));
  const queryClient = useQueryClient();
  // Stays pending until the list is refreshed, so a restored row can't be clicked again.
  const restore = useMutation({
    mutationFn: restoreTicket,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tickets"] }),
  });

  const total = data?.total ?? 0;
  const pageCount = Math.max(Math.ceil(total / DEFAULT_PAGE_SIZE), 1);
  // Past the end, e.g. after restoring the only ticket of the last page.
  if (data && !isPlaceholderData && page > pageCount) {
    return <Navigate to={pageCount > 1 ? `?page=${pageCount}` : "?"} replace />;
  }

  function goTo(next: number) {
    setSearchParams(next > 1 ? { page: String(next) } : {});
  }

  return (
    <div>
      <h1 className="text-3xl font-extrabold tracking-tight">Deleted tickets</h1>

      {restore.isError && (
        <Alert variant="destructive" className="mt-6">
          <CircleAlert />
          <AlertDescription>
            Could not restore ticket #{restore.variables}. Please try again.
          </AlertDescription>
        </Alert>
      )}

      <div className="mt-6">
        {isError ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>Could not load the deleted tickets. Please try again.</AlertDescription>
          </Alert>
        ) : data && total === 0 ? (
          <p className="text-sm text-muted-foreground">No deleted tickets.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table aria-label="Deleted tickets" aria-busy={isPending} className="tabular-nums">
              <TableHeader>
                <TableRow>
                  {COLUMNS.map((column) => (
                    <TableHead key={column} className="first:pl-4">
                      {column}
                    </TableHead>
                  ))}
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data === undefined
                  ? [0, 1, 2].map((row) => (
                      <TableRow key={row}>
                        {COLUMNS.map((column) => (
                          <TableCell key={column} className="first:pl-4">
                            <Skeleton className={column === "#" ? "h-4 w-8" : "h-4 w-24"} />
                          </TableCell>
                        ))}
                        <TableCell />
                      </TableRow>
                    ))
                  : data.tickets.map((ticket) => (
                      <TableRow key={ticket.id}>
                        <TableCell className="pl-4 text-muted-foreground">{ticket.id}</TableCell>
                        <TableCell>
                          <span className="block max-w-xs truncate font-medium" title={ticket.subject}>
                            {ticket.subject}
                          </span>
                        </TableCell>
                        <TableCell>
                          {ticket.studentName && <div>{ticket.studentName}</div>}
                          <div
                            className={ticket.studentName ? "text-xs text-muted-foreground" : undefined}
                          >
                            {ticket.studentEmail}
                          </div>
                        </TableCell>
                        <TableCell>
                          <TicketStatusLabel status={ticket.status} />
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {new Date(ticket.deletedAt).toLocaleString()}
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            aria-label={`Restore ticket #${ticket.id}`}
                            disabled={restore.isPending}
                            onClick={() => restore.mutate(ticket.id)}
                          >
                            <ArchiveRestore aria-hidden />
                            Restore
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
              </TableBody>
            </Table>
          </div>
        )}
        {!isError && pageCount > 1 && (
          <nav
            aria-label="Pagination"
            className="mt-4 flex items-center justify-end gap-3 text-sm text-muted-foreground"
          >
            <span>
              Page {page} of {pageCount}
            </span>
            <Button variant="outline" size="sm" disabled={page === 1} onClick={() => goTo(page - 1)}>
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pageCount}
              onClick={() => goTo(page + 1)}
            >
              Next
            </Button>
          </nav>
        )}
      </div>
    </div>
  );
}
