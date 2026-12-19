import { useQuery } from "@tanstack/react-query";
import {
  type ColumnFiltersState,
  columnFilteringFeature,
  createColumnHelper,
  functionalUpdate,
  type PaginationState,
  rowPaginationFeature,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  type Updater,
  useTable,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleAlert,
  X,
} from "lucide-react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router";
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
import { TicketStatusLabel, TicketStatusStrip } from "../components/TicketStatus";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  assigneesQuery,
  DEFAULT_PAGE_SIZE,
  DEFAULT_TICKET_SORT,
  PAGE_SIZE_OPTIONS,
  parseTicketListParams,
  TICKET_CATEGORY_LABELS,
  TICKET_FILTER_PARAMS,
  TICKET_LINK_FILTERS,
  type Ticket,
  type TicketFilterParam,
  type TicketLinkFilter,
  type TicketListParams,
  TicketCategory,
  ticketsQuery,
  EDITABLE_STATUSES,
} from "../lib/tickets";

// Options of the select filters; null is "no filter".
type FilterOption = { label: string; value: string | null };

const STATUS_OPTIONS: FilterOption[] = [
  { label: "All statuses", value: null },
  ...EDITABLE_STATUSES.map((status) => ({ label: status, value: status })),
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

const PAGE_SIZE_SELECT_OPTIONS: FilterOption[] = PAGE_SIZE_OPTIONS.map((size) => ({
  label: String(size),
  value: String(size),
}));

const features = tableFeatures({ rowSortingFeature, columnFilteringFeature, rowPaginationFeature });
const columnHelper = createColumnHelper<typeof features, Ticket>();

// Column ids are the API's sortBy values (see TICKET_SORT_FIELDS).
const columns = columnHelper.columns([
  columnHelper.accessor("id", {
    header: "#",
    sortDescFirst: true,
    enableColumnFilter: false,
    // The status strip runs down this first cell (made `relative` in the row below).
    cell: ({ row: { original: ticket } }) => (
      <>
        <TicketStatusStrip status={ticket.status} />
        <span className="text-muted-foreground">{ticket.id}</span>
      </>
    ),
  }),
  columnHelper.accessor("subject", {
    header: "Subject",
    sortDescFirst: false,
    cell: ({ row: { original: ticket } }) => <SubjectLink ticket={ticket} />,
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
    cell: (info) => <TicketStatusLabel status={info.getValue()} />,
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

function toPaginationState(params: TicketListParams): PaginationState {
  return { pageIndex: params.page - 1, pageSize: params.pageSize };
}

function toColumnFilters(params: TicketListParams): ColumnFiltersState {
  return Object.entries(FILTER_PARAM_BY_COLUMN).flatMap(([id, param]) =>
    params[param] ? [{ id, value: params[param] }] : [],
  );
}

type TicketsPageProps = {
  title?: string;
  // Only the tickets assigned to the logged-in user (the My tickets page).
  assignedToMe?: boolean;
};

export function TicketsPage({ title = "Tickets", assignedToMe = false }: TicketsPageProps) {
  // Filters, sort and page live in the URL (?subject=refund&status=Open&sortBy=subject
  // &sortOrder=asc&page=2), so reloading keeps them. The server filters, sorts and pages.
  const [searchParams, setSearchParams] = useSearchParams();
  const listParams: TicketListParams = {
    ...parseTicketListParams(searchParams),
    // My tickets are always your own, whatever assignee the URL names.
    ...(assignedToMe && { assignedTo: "me" as const, assignee: undefined }),
  };
  const sorting = toSortingState(listParams);
  const columnFilters = toColumnFilters(listParams);
  const pagination = toPaginationState(listParams);
  const { data, isFetching, isError, isPlaceholderData } = useQuery(ticketsQuery(listParams));
  // Past the last page, e.g. after resolving the only ticket on it, or an old link.
  const pastEnd = data !== undefined && data.tickets.length === 0 && data.total > 0;
  // While a new list loads, the previous one stays on screen. Not an empty one: "No tickets ..."
  // would then be said about the new filters, so that shows the loading rows instead.
  const shown = pastEnd || (isPlaceholderData && data?.total === 0) ? undefined : data;
  const tickets = shown?.tickets;
  const total = shown?.total;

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
        // A new order starts again at page 1.
        params.delete("page");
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
        // Different filters give different pages: start again at page 1.
        params.delete("page");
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

  function onPaginationChange(updater: Updater<PaginationState>) {
    const next = functionalUpdate(updater, pagination);
    // A new page size starts again at page 1, so the page number keeps making sense.
    const page = next.pageSize === pagination.pageSize ? next.pageIndex + 1 : 1;
    setSearchParams(
      (params) => {
        if (page > 1) params.set("page", String(page));
        else params.delete("page");
        if (next.pageSize !== DEFAULT_PAGE_SIZE) params.set("pageSize", String(next.pageSize));
        else params.delete("pageSize");
        return params;
      },
      { replace: true },
    );
  }

  // manualSorting / manualFiltering / manualPagination: the server returns one page of rows,
  // already filtered and sorted; the table only keeps track of the sort, filters and page.
  const table = useTable({
    features,
    columns,
    data: tickets ?? NO_TICKETS,
    getRowId: (ticket) => String(ticket.id),
    state: { sorting, columnFilters, pagination },
    onSortingChange,
    onColumnFiltersChange,
    onPaginationChange,
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
    autoResetPageIndex: false,
    rowCount: total ?? 0,
    enableMultiSort: false,
    enableSortingRemoval: false,
  });

  const subjectColumn = table.getColumn("subject");
  const senderColumn = table.getColumn("studentEmail");
  const categoryColumn = table.getColumn("category");
  const statusColumn = table.getColumn("status");
  const filtered =
    columnFilters.length > 0 || TICKET_LINK_FILTERS.some((param) => listParams[param]);

  // Removes a filter that has no column, e.g. "Resolved automatically", back to page 1.
  function removeLinkFilter(param: TicketLinkFilter) {
    setSearchParams(
      (params) => {
        params.delete(param);
        params.delete("page");
        return params;
      },
      { replace: true },
    );
  }

  // One URL update: two setSearchParams calls in a row would overwrite each other.
  function clearFilters() {
    setSearchParams(
      (params) => {
        for (const param of [...TICKET_FILTER_PARAMS, ...TICKET_LINK_FILTERS]) params.delete(param);
        params.delete("page");
        return params;
      },
      { replace: true },
    );
  }

  // The same list on its last page.
  function lastPageSearch(total: number) {
    const params = new URLSearchParams(searchParams);
    const lastPage = Math.ceil(total / listParams.pageSize);
    if (lastPage > 1) params.set("page", String(lastPage));
    else params.delete("page");
    return `?${params}`;
  }

  return (
    <div>
      {/* Only on a fresh answer: an old cached one may have fewer tickets than there are now. */}
      {pastEnd && !isFetching && !isError && <Navigate to={lastPageSearch(data.total)} replace />}
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>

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
        {listParams.resolvedBy === "ai" && (
          <LinkFilterButton
            label="Resolved automatically"
            onRemove={() => removeLinkFilter("resolvedBy")}
          />
        )}
        {listParams.assignee && (
          <AssigneeFilterButton
            assignee={listParams.assignee}
            onRemove={() => removeLinkFilter("assignee")}
          />
        )}
        {filtered && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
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
        ) : total === 0 ? (
          <EmptyMessage params={listParams} filtered={filtered} />
        ) : (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table aria-label={title} aria-busy={tickets === undefined} className="tabular-nums">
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
                          className={header.column.id === "id" ? "pl-4" : undefined}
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
                          <TableCell
                            key={cell.id}
                            className={cell.column.id === "id" ? "relative pl-4" : undefined}
                          >
                            <table.FlexRender cell={cell} />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
              </TableBody>
            </Table>
          </div>
        )}
        {!isError && total !== undefined && total > 0 && (
          <Pagination table={table} total={total} />
        )}
      </div>
    </div>
  );
}

// The subject opens the ticket's page. The list's path, filters, sort and page go along as
// link state, so "Back to tickets" returns to the same view (Tickets or My tickets).
function SubjectLink({ ticket }: { ticket: Ticket }) {
  const { pathname, search } = useLocation();
  return (
    <Link
      to={`/tickets/${ticket.id}`}
      state={{ from: pathname + search }}
      title={ticket.subject}
      className="block max-w-xs truncate font-medium hover:underline"
    >
      {ticket.subject}
    </Link>
  );
}

// A filter that has no column, in the filter bar: click it to remove the filter.
function LinkFilterButton({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <Button
      variant="secondary"
      size="sm"
      // A long name is cut off, so that the button fits the page.
      className="max-w-full sm:max-w-sm"
      title={label}
      aria-label={`Remove filter: ${label}`}
      onClick={onRemove}
    >
      <span className="truncate">{label}</span>
      <X aria-hidden />
    </Button>
  );
}

// The name of the user an ?assignee= filter points to; undefined while loading, for "none" and
// for an id that is not in the team, or when the names could not be loaded.
function useAssigneeName(assignee: string | undefined) {
  const enabled = assignee !== undefined && assignee !== "none";
  const { data, isPending, isError } = useQuery({ ...assigneesQuery, enabled });
  return {
    name: data?.find(({ id }) => id === assignee)?.name,
    isLoading: enabled && isPending,
    // Not loaded at all: the id may well be in the team.
    isUnavailable: isError && data === undefined,
  };
}

// Why the list is empty. When only a person (and maybe a status) is chosen it says that they
// have no tickets, e.g. "No open tickets assigned to Priya."
function EmptyMessage({ params, filtered }: { params: TicketListParams; filtered: boolean }) {
  const { assignee, assignedTo, status, subject, sender, category, resolvedBy } = params;
  const { name, isLoading } = useAssigneeName(assignee);
  const tickets = status ? `${status.toLowerCase()} tickets` : "tickets";

  let message: string;
  if (!filtered) {
    message = assignedTo ? "No tickets assigned to you yet." : "No tickets yet.";
  } else if (subject || sender || category || resolvedBy || !(assignee || assignedTo)) {
    message = "No tickets match these filters.";
  } else if (assignee === "none") {
    message = `No unassigned ${tickets}.`;
  } else if (isLoading) {
    return <Skeleton role="status" aria-label="Loading the agent's name" className="h-5 w-64" />;
  } else {
    message = `No ${tickets} assigned to ${assignedTo ? "you" : (name ?? "this agent")}.`;
  }
  return <p className="text-sm wrap-break-word text-muted-foreground">{message}</p>;
}

// The ?assignee= filter: "Unassigned" for "none", else the name of the user with this id.
function AssigneeFilterButton({ assignee, onRemove }: { assignee: string; onRemove: () => void }) {
  const { name, isLoading, isUnavailable } = useAssigneeName(assignee);
  const shownName =
    name ?? (isLoading ? "…" : isUnavailable ? "name unavailable" : "Unknown agent");
  return (
    <LinkFilterButton
      label={assignee === "none" ? "Unassigned" : `Assigned to: ${shownName}`}
      onRemove={onRemove}
    />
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

// Below the table: which tickets are shown, rows per page and page buttons.
function Pagination({
  table,
  total,
}: {
  table: ReturnType<typeof useTable<typeof features, Ticket>>;
  total: number;
}) {
  const { pageIndex, pageSize } = table.state.pagination;
  const pageCount = Math.max(table.getPageCount(), 1);
  const first = pageIndex * pageSize + 1;
  const last = Math.min((pageIndex + 1) * pageSize, total);

  return (
    <nav
      aria-label="Pagination"
      className="mt-4 flex flex-wrap items-center justify-between gap-4 text-sm text-muted-foreground"
    >
      <p aria-live="polite">
        {first <= total ? `Showing ${first}–${last} of ${total}` : `${total} tickets`}
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span id="rows-per-page">Rows per page</span>
          <Select
            items={PAGE_SIZE_SELECT_OPTIONS}
            value={String(pageSize)}
            onValueChange={(value) => value && table.setPageSize(Number(value))}
          >
            <SelectTrigger aria-labelledby="rows-per-page" className="w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZE_SELECT_OPTIONS.map((option) => (
                <SelectItem key={option.label} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <span>
          Page {pageIndex + 1} of {pageCount}
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="First page"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.firstPage()}
          >
            <ChevronsLeft aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Previous page"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Next page"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            <ChevronRight aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Last page"
            // Also enabled past the end (e.g. an old link), to get back to real tickets.
            disabled={pageIndex === pageCount - 1}
            onClick={() => table.lastPage()}
          >
            <ChevronsRight aria-hidden />
          </Button>
        </div>
      </div>
    </nav>
  );
}
