import { queryOptions } from "@tanstack/react-query";
import { api } from "./api";

// GET /api/dashboard (see server/src/modules/dashboard/dashboard.service.ts).
export type DashboardStats = {
  totalTickets: number;
  openTickets: number;
  // Open tickets assigned to the logged-in user.
  myOpenTickets: number;
  // Resolved / Closed tickets still assigned to the AI agent.
  resolvedByAi: number;
  // resolvedByAi out of totalTickets, one decimal.
  resolvedByAiPercent: number;
  // From arrival to Resolved / Closed; null when nothing is resolved yet.
  averageResolutionSeconds: number | null;
  // New tickets on each of the last 30 days, oldest first, in the viewer's time zone.
  ticketsPerDay: TicketsOnDay[];
};

// date is "YYYY-MM-DD" (a local day, no time).
export type TicketsOnDay = { date: string; count: number };

// The browser's time zone, so the chart's days are the viewer's days.
function viewerTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export async function fetchDashboard(signal?: AbortSignal) {
  // Keep in sync with dashboardQuerySchema in server/src/modules/dashboard/dashboard.schema.ts.
  const { data } = await api.get<DashboardStats>("/dashboard", {
    params: { timeZone: viewerTimeZone() },
    signal,
  });
  return data;
}

// Use with useQuery. Under ["tickets"], so any ticket change refreshes it.
export const dashboardQuery = queryOptions({
  queryKey: ["tickets", "dashboard"],
  queryFn: ({ signal }) => fetchDashboard(signal),
});

// GET /api/dashboard/workload (admins only), most open tickets first.
export type TeamWorkload = {
  agents: {
    id: string;
    name: string;
    openTickets: number;
    // Resolved or Closed since Monday, in the viewer's time zone.
    resolvedThisWeek: number;
  }[];
  // Open tickets assigned to nobody.
  unassignedOpen: number;
};

export async function fetchWorkload(signal?: AbortSignal) {
  const { data } = await api.get<TeamWorkload>("/dashboard/workload", {
    params: { timeZone: viewerTimeZone() },
    signal,
  });
  return data;
}

// Use with useQuery, for admins only. Under ["tickets"], so any ticket change refreshes it.
export const workloadQuery = queryOptions({
  queryKey: ["tickets", "dashboard", "workload"],
  queryFn: ({ signal }) => fetchWorkload(signal),
});

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// A duration in its two largest units: "45s", "12m", "3h 20m", "2d 4h". "—" for none.
export function formatDuration(seconds: number | null) {
  if (seconds === null) return "—";
  if (seconds < MINUTE) return `${Math.round(seconds)}s`;
  if (seconds < HOUR) return `${Math.floor(seconds / MINUTE)}m`;
  if (seconds < DAY) {
    const minutes = Math.floor((seconds % HOUR) / MINUTE);
    return `${Math.floor(seconds / HOUR)}h${minutes ? ` ${minutes}m` : ""}`;
  }
  const hours = Math.floor((seconds % DAY) / HOUR);
  return `${Math.floor(seconds / DAY)}d${hours ? ` ${hours}h` : ""}`;
}

// "2026-12-16" as a short local date, e.g. "Dec 16". Parsed as a local day (not UTC midnight),
// so it never shifts to the day before.
export function formatDay(date: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year!, month! - 1, day!).toLocaleDateString(undefined, options);
}

// Gridline values for a bar chart whose tallest bar is `max`: 0 up to a round top in about four
// equal, round steps (1, 2 or 5 times a power of ten). At least 0 and 1.
export function chartTicks(max: number) {
  if (max <= 0) return [0, 1];
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!);
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: top / step + 1 }, (_, i) => i * step);
}
