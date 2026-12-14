import { useQuery } from "@tanstack/react-query";
import {
  type ColumnFiltersState,
  columnFilteringFeature,
  createColumnHelper,
  functionalUpdate,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  type Updater,
  useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, CircleAlert, X } from "lucide-react";
import { useSearchParams } from "react-router";
import { DebouncedInput } from "@/components/DebouncedInput";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  parseTicketListParams,
  TICKET_CATEGORY_LABELS,
  TICKET_FILTER_PARAMS,
  type Ticket,
  type TicketFilterParam,
  type TicketListParams,
  TicketCategory,
  TicketStatus,
  ticketsQuery,
} from "../lib/tickets";

const STATUS_BADGE = {
  [TicketStatus.Open]: "default",
  [TicketStatus.Resolved]: "secondary",
  [TicketStatus.Closed]: "outline",
} as const;

// Options of the select filters; null is "no filter".
type FilterOption = { label: string; value: string | null };

const STATUS_OPTIONS: FilterOption[] = [
  { label: "All statuses", value: null },
  ...Object.values(TicketStatus).map((status) => ({ label: status, value: status })),
];

const CATEGORY_OPTIONS: FilterOption[] = [
  { label: "All categories", value: null },
  ...Object.values(TicketCategory).map((category) => ({
    label: TICKET_CATEGORY_LABELS[category],
    value: category,
  })),
];

// Stable empty array, so the table does not rebuild its rows on every render while loading.
const NO_TICKETS: Ticket[] = [];

const features = tableFeatures({ rowSortingFeature, columnFilteringFeature });
const columnHelper = createColumnHelper<typeof features, Ticket>();

// Column ids are the API's sortBy values (see TICKET_SORT_FIELDS).
const columns = columnHelper.columns([
  columnHelper.accessor("id", {
    header: "#",
    sortDescFirst: true,
    enableColumnFilter: false,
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
    header: "Sender",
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
  columnHelper.accessor("category", {
    header: "Category",
    sortDescFirst: false,
    cell: (info) => {
      const category = info.getValue();
      return category ? (
        <Badge variant="outline">{TICKET_CATEGORY_LABELS[category]}</Badge>
      ) : (
        <span className="text-muted-foreground">Uncategorized</span>
      );
    },
  }),
  columnHelper.accessor("status", {
    header: "Status",
    sortDescFirst: false,
    cell: (info) => <Badge variant={STATUS_BADGE[info.getValue()]}>{info.getValue()}</Badge>,
  }),
  columnHelper.accessor("createdAt", {
    header: "Received",
    sortDescFirst: true,
    enableColumnFilter: false,
    cell: (info) => (
      <span className="text-muted-foreground">{new Date(info.getValue()).toLocaleString()}</span>
    ),
  }),
]);

// Which URL / API param holds each filterable column's filter.
const FILTER_PARAM_BY_COLUMN: Record<string, TicketFilterParam> = {
  subject: "subject",
  studentEmail: "sender",
  category: "category",
  status: "status",
};

function toSortingState(params: TicketListParams): SortingState {
  return [{ id: params.sortBy, desc: params.sortOrder === "desc" }];
}

function toColumnFilters(params: TicketListParams): ColumnFiltersState {
  return Object.entries(FILTER_PARAM_BY_COLUMN).flatMap(([id, param]) =>
    params[param] ? [{ id, value: params[param] }] : [],
  );
}

export function TicketsPage() {
  // Filters and sort live in the URL (?subject=refund&status=Open&sortBy=subject&sortOrder=asc),
  // so reloading keeps them. The server does the filtering and sorting.
  const [searchParams, setSearchParams] = useSearchParams();
  const listParams = parseTicketListParams(searchParams);
  const sorting = toSortingState(listParams);
  const columnFilters = toColumnFilters(listParams);
  const { data: tickets, isPending, isFetching, isError } = useQuery(ticketsQuery(listParams));

  function onSortingChange(updater: Updater<SortingState>) {
    const [next] = functionalUpdate(updater, sorting);
    const nextSort = next
      ? parseTicketListParams(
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

  function onColumnFiltersChange(updater: Updater<ColumnFiltersState>) {
    const next = functionalUpdate(updater, columnFilters);
    setSearchParams(
      (params) => {
        for (const param of TICKET_FILTER_PARAMS) params.delete(param);
        for (const { id, value } of next) {
          const param = FILTER_PARAM_BY_COLUMN[id];
          const text = typeof value === "string" ? value.trim() : "";
          if (param && text) params.set(param, text);
        }
        return params;
      },
      { replace: true },
    );
  }

  // manualSorting / manualFiltering: the server returns the rows already filtered and sorted;
  // the table only keeps track of the active sort and filters.
  const table = useTable({
    features,
    columns,
    data: tickets ?? NO_TICKETS,
    getRowId: (ticket) => String(ticket.id),
    state: { sorting, columnFilters },
    onSortingChange,
    onColumnFiltersChange,
    manualSorting: true,
    manualFiltering: true,
    enableMultiSort: false,
    enableSortingRemoval: false,
  });

  const subjectColumn = table.getColumn("subject");
  const senderColumn = table.getColumn("studentEmail");
  const categoryColumn = table.getColumn("category");
  const statusColumn = table.getColumn("status");
  const filtered = columnFilters.length > 0;


  return (
    <div>
      <h1 className="text-2xl font-semibold">Tickets</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Support emails. Filter them below, or click a column heading to sort.
      </p>

      <search aria-label="Filter tickets" className="mt-6 flex flex-wrap items-center gap-2">
        <DebouncedInput
          type="search"
          aria-label="Filter by subject"
          placeholder="Subject…"
          maxLength={200}
          className="w-56"
          value={listParams.subject ?? ""}
          onChange={(value) => subjectColumn?.setFilterValue(value)}
        />
        <DebouncedInput
          type="search"
          aria-label="Filter by sender"
          placeholder="Sender name or email…"
          maxLength={200}
          className="w-56"
          value={listParams.sender ?? ""}
          onChange={(value) => senderColumn?.setFilterValue(value)}
        />
        <FilterSelect
          label="Filter by category"
          options={CATEGORY_OPTIONS}
          value={listParams.category ?? null}
          onChange={(value) => categoryColumn?.setFilterValue(value ?? undefined)}
        />
        <FilterSelect
          label="Filter by status"
          options={STATUS_OPTIONS}
          value={listParams.status ?? null}
          onChange={(value) => statusColumn?.setFilterValue(value ?? undefined)}
        />
        {filtered && (
          <Button variant="ghost" size="sm" onClick={() => table.setColumnFilters([])}>
            <X aria-hidden />
            Clear filters
          </Button>
        )}
      </search>

      <div className="mt-4">
        {isError ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>Could not load the tickets. Please try again.</AlertDescription>
          </Alert>
        ) : tickets?.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {filtered ? "No tickets match these filters." : "No tickets yet."}
          </p>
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

// A dropdown filter in the filter bar. `null` is the "All ..." option.
function FilterSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: FilterOption[];
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  return (
    <Select items={options} value={value} onValueChange={(next) => onChange(next ?? null)}>
      <SelectTrigger aria-label={label} className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.label} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
