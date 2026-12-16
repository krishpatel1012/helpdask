import { useQuery } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { type DashboardStats as Stats, dashboardQuery, formatDuration } from "../lib/dashboard";

const STATS: { label: string; value: (stats: Stats) => string }[] = [
  { label: "Total tickets", value: (s) => s.totalTickets.toLocaleString() },
  { label: "Open tickets", value: (s) => s.openTickets.toLocaleString() },
  { label: "Resolved by AI", value: (s) => s.resolvedByAi.toLocaleString() },
  { label: "% resolved by AI", value: (s) => `${s.resolvedByAiPercent}%` },
  {
    label: "Average resolution time",
    value: (s) => formatDuration(s.averageResolutionSeconds),
  },
];

const GRID = "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5";

// The ticket numbers at the top of the home page.
export function DashboardStats() {
  const { data, isPending, isError } = useQuery(dashboardQuery);

  if (isPending) {
    return (
      <div role="status" aria-label="Loading the dashboard" className={GRID}>
        {STATS.map(({ label }) => (
          <Skeleton key={label} className="h-24 rounded-xl" />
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
    <div className={GRID}>
      {STATS.map(({ label, value }) => (
        <Card key={label} size="sm" role="group" aria-label={label}>
          <CardHeader>
            <CardTitle className="font-normal text-muted-foreground">{label}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold tabular-nums">{value(data)}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
