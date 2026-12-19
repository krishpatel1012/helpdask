import { useQuery } from "@tanstack/react-query";
import { CircleAlert, Users } from "lucide-react";
import { Link } from "react-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { type TeamWorkload as Workload, workloadQuery } from "../lib/dashboard";

const UNASSIGNED_OPEN = "/tickets?assignee=none&status=Open";

// Admins only: how many tickets each admin and agent has open and resolved this week. The names
// and the open counts open the ticket list filtered to that person.
export function TeamWorkload() {
  const { data, isPending, isError } = useQuery(workloadQuery);

  return (
    <section
      aria-labelledby="workload-heading"
      className="overflow-hidden rounded-xl border bg-card"
    >
      <header className="flex items-center gap-3 px-5 pt-5 pb-4">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"
        >
          <Users className="size-5" />
        </span>
        <h2 id="workload-heading" className="text-lg font-extrabold tracking-tight">
          Team workload
        </h2>
      </header>

      {isPending ? (
        <div
          role="status"
          aria-label="Loading the team workload"
          className="grid gap-5 px-5 pt-2 pb-6"
        >
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="px-5 pb-5">
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>Could not load the team workload. Please try again.</AlertDescription>
          </Alert>
        </div>
      ) : data.agents.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">No agents yet.</p>
      ) : (
        <WorkloadTable workload={data} />
      )}
    </section>
  );
}

function WorkloadTable({ workload: { agents, unassignedOpen } }: { workload: Workload }) {
  return (
    <Table aria-labelledby="workload-heading" className="tabular-nums">
      <TableHeader>
        <TableRow>
          <TableHead className="pl-5">Agent</TableHead>
          <TableHead className="text-right">Open</TableHead>
          <TableHead className="pr-5 text-right">Resolved this week</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {agents.map(({ id, name, openTickets, resolvedThisWeek }) => {
          const list = `/tickets?${new URLSearchParams({ assignee: id })}`;
          return (
            <TableRow key={id}>
              <TableCell className="pl-5">
                <Link
                  to={list}
                  title={name}
                  className="block max-w-32 truncate font-semibold hover:underline sm:max-w-xs"
                >
                  {name}
                </Link>
              </TableCell>
              <TableCell className="text-right">
                <OpenCount name={name} count={openTickets} to={`${list}&status=Open`} />
              </TableCell>
              <TableCell className="pr-5 text-right">{resolvedThisWeek.toLocaleString()}</TableCell>
            </TableRow>
          );
        })}
        <TableRow>
          <TableCell className="pl-5">
            <Link to={UNASSIGNED_OPEN} className="text-muted-foreground hover:underline">
              Unassigned
            </Link>
          </TableCell>
          <TableCell className="text-right">
            <OpenCount name="Unassigned" count={unassignedOpen} to={UNASSIGNED_OPEN} />
          </TableCell>
          <TableCell className="pr-5 text-right text-muted-foreground">—</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

// An open ticket count that opens those tickets; its name says whose they are.
function OpenCount({ name, count, to }: { name: string; count: number; to: string }) {
  const shown = count.toLocaleString();
  return (
    <Link
      to={to}
      aria-label={`${name}: ${shown} open ${count === 1 ? "ticket" : "tickets"}`}
      className="font-semibold text-primary hover:underline"
    >
      {shown}
    </Link>
  );
}
