import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { chartTicks, dashboardQuery, formatDay, type TicketsOnDay } from "../lib/dashboard";

const TITLE = "New tickets, last 30 days";

// "1 ticket" / "5 tickets".
function tickets(count: number) {
  return `${count.toLocaleString()} ${count === 1 ? "ticket" : "tickets"}`;
}

// A date label under every 7th bar, counted back from today, so the last bar is always labelled.
function hasLabel(index: number, total: number) {
  return (total - 1 - index) % 7 === 0;
}

// Centred over its bar, except near the edges, where it lines up with the bar's outer side so it
// stays inside the card.
function tooltipPosition(index: number, total: number) {
  if (index < 3) return "left-0";
  if (index >= total - 3) return "right-0";
  return "left-1/2 -translate-x-1/2";
}

// Bar chart of the tickets that arrived on each of the last 30 days, under the dashboard numbers.
// Plain HTML bars: one series (no legend), hover shows the day and count, and a table gives
// screen readers the same numbers. Uses the dashboard query, so it costs no extra request.
export function TicketsPerDayChart() {
  const { data, isPending, isError } = useQuery(dashboardQuery);

  // An error is already shown by the dashboard numbers above.
  if (isError) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          {TITLE}
          {data && (
            <span className="text-sm font-normal text-muted-foreground tabular-nums">
              {tickets(data.ticketsPerDay.reduce((sum, day) => sum + day.count, 0))} in total
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <Skeleton role="status" aria-label="Loading the chart" className="h-56 w-full" />
        ) : (
          <Bars days={data.ticketsPerDay} />
        )}
      </CardContent>
    </Card>
  );
}

function Bars({ days }: { days: TicketsOnDay[] }) {
  const ticks = chartTicks(Math.max(0, ...days.map((day) => day.count)));
  const top = ticks.at(-1)!;

  return (
    <>
      {/* The picture, for sighted users; the table below carries the same numbers. */}
      <div aria-hidden="true" className="flex gap-2">
        {/* y axis: one value per gridline, top first. */}
        <div className="relative h-48 w-6 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0"
              style={{ bottom: `${(tick / top) * 100}%`, transform: "translateY(50%)" }}
            >
              {tick}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative h-48">
            {/* Gridlines: recessive, behind the bars. */}
            {ticks.map((tick) => (
              <div
                key={tick}
                className={
                  tick === 0
                    ? "absolute inset-x-0 border-t border-border"
                    : "absolute inset-x-0 border-t border-dashed border-border/60"
                }
                style={{ bottom: `${(tick / top) * 100}%` }}
              />
            ))}

            <div className="absolute inset-0 flex items-end gap-0.5">
              {days.map((day, index) => (
                // The whole column is the hover target, taller and wider than the bar.
                <div
                  key={day.date}
                  data-testid="chart-day"
                  className="group relative flex h-full flex-1 items-end justify-center hover:bg-muted/60"
                >
                  <div
                    className="w-full max-w-6 rounded-t-[4px] bg-chart-1"
                    style={{ height: `${(day.count / top) * 100}%` }}
                  />
                  <div
                    className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md group-hover:block ${tooltipPosition(index, days.length)}`}
                  >
                    <div className="text-muted-foreground">
                      {formatDay(day.date, { weekday: "short", month: "short", day: "numeric" })}
                    </div>
                    <div className="font-medium tabular-nums">{tickets(day.count)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* x axis: a date under every 7th bar, ending at today. */}
          <div className="mt-1 flex gap-0.5 text-xs text-muted-foreground">
            {days.map((day, index) => (
              <div key={day.date} className="relative h-4 flex-1">
                {hasLabel(index, days.length) && (
                  <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">
                    {formatDay(day.date)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* sr-only on a wrapper: a <table> ignores the 1px height and would still make the
          page taller (an empty scroll below the chart). */}
      <div className="sr-only">
        <table>
          <caption>{TITLE}</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">New tickets</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <th scope="row">
                  {formatDay(day.date, { weekday: "long", month: "long", day: "numeric" })}
                </th>
                <td>{day.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
