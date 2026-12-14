import { useQuery } from "@tanstack/react-query";
import {
  createColumnHelper,
  functionalUpdate,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  type Updater,
  useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, CircleAlert } from "lucide-react";
import { useSearchParams } from "react-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import {
  DEFAULT_TICKET_SORT,
  parseTicketSort,
  type Ticket,
  TicketStatus,
  type TicketSort,
  ticketsQuery,
} from "../lib/tickets";

const STATUS_BADGE = {
  [TicketStatus.Open]: "default",
  [TicketStatus.Resolved]: "secondary",
  [TicketStatus.Closed]: "outline",
} as const;

// Stable empty array, so the table does not rebuild its rows on every render while loading.
const NO_TICKETS: Ticket[] = [];

const features = tableFeatures({ rowSortingFeature });
const columnHelper = createColumnHelper<typeof features, Ticket>();

// Column ids are the API's sortBy values (see TICKET_SORT_FIELDS).
const columns = columnHelper.columns([
  columnHelper.accessor("id", {
    header: "#",
    sortDescFirst: true,
    cell: (info) => <span className="text-muted-foreground">{info.getValue()}</span>,
  }),
  columnHelper.accessor("subject", {
    header: "Subject",
    sortDescFirst: false,
    cell: (info) => (
      <div className="max-w-xs truncate font-medium" title={info.getValue()}>
        {info.getValue()}
      </div>
    ),
  }),
  columnHelper.accessor("studentEmail", {
    header: "Student",
    sortDescFirst: false,
    cell: ({ row: { original: ticket } }) =>
      ticket.studentName ? (
        <>
          <div>{ticket.studentName}</div>
          <div className="text-xs text-muted-foreground">{ticket.studentEmail}</div>
        </>
      ) : (
        ticket.studentEmail
      ),
  }),
  columnHelper.accessor("status", {
    header: "Status",
    sortDescFirst: false,
    cell: (info) => <Badge variant={STATUS_BADGE[info.getValue()]}>{info.getValue()}</Badge>,
  }),
  columnHelper.accessor("createdAt", {
    header: "Received",
    sortDescFirst: true,
    cell: (info) => (
      <span className="text-muted-foreground">{new Date(info.getValue()).toLocaleString()}</span>
    ),
  }),
]);

function toSortingState(sort: TicketSort): SortingState {
  return [{ id: sort.sortBy, desc: sort.sortOrder === "desc" }];
}

export function TicketsPage() {
  // The sort lives in the URL (?sortBy=subject&sortOrder=asc), so reloading keeps it.
  const [searchParams, setSearchParams] = useSearchParams();
  const sort = parseTicketSort(searchParams);
  const sorting = toSortingState(sort);
  const { data: tickets, isPending, isFetching, isError } = useQuery(ticketsQuery(sort));

  function onSortingChange(updater: Updater<SortingState>) {
    const [next] = functionalUpdate(updater, sorting);
    const nextSort = next
      ? parseTicketSort(
          new URLSearchParams({ sortBy: next.id, sortOrder: next.desc ? "desc" : "asc" }),
        )
      : DEFAULT_TICKET_SORT;
    setSearchParams(
      (params) => {
        params.set("sortBy", nextSort.sortBy);
        params.set("sortOrder", nextSort.sortOrder);
        return params;
      },
      { replace: true },
    );
  }

  // The server sorts the rows (manualSorting); the table only tracks which header is active.
  const table = useTable({
    features,
    columns,
    data: tickets ?? NO_TICKETS,
    getRowId: (ticket) => String(ticket.id),
    state: { sorting },
    onSortingChange,
    manualSorting: true,
    enableMultiSort: false,
    enableSortingRemoval: false,
  });

  return (
    <div>
      <h1 className="text-2xl font-semibold">Tickets</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Support emails. Click a column heading to sort.
      </p>

      <div className="mt-6">
        {isError ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>Could not load the tickets. Please try again.</AlertDescription>
          </Alert>
        ) : tickets?.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tickets yet.</p>
        ) : (
          <Table aria-label="Tickets" aria-busy={isPending || isFetching}>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    const SortIcon =
                      sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;
                    return (
                      <TableHead
                        key={header.id}
                        aria-sort={
                          sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"
                        }
                      >
                        <Button
                          variant="ghost"
                          size="sm"
                          className="-ml-2"
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          <table.FlexRender header={header} />
                          <SortIcon
                            aria-hidden
                            className={sorted ? undefined : "text-muted-foreground"}
                          />
                        </Button>
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {tickets === undefined
                ? [0, 1, 2].map((row) => (
                    <TableRow key={row}>
                      {table.getAllLeafColumns().map((column) => (
                        <TableCell key={column.id}>
                          <Skeleton className={column.id === "id" ? "h-4 w-8" : "h-4 w-24"} />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                : table.getRowModel().rows.map((row) => (
                    <TableRow key={row.id}>
                      {row.getAllCells().map((cell) => (
                        <TableCell key={cell.id}>
                          <table.FlexRender cell={cell} />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
