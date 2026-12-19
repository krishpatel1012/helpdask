import { useQuery } from "@tanstack/react-query";
import { DashboardStats } from "../components/DashboardStats";
import { TeamWorkload } from "../components/TeamWorkload";
import { TicketsPerDayChart } from "../components/TicketsPerDayChart";
import { YourQueue } from "../components/YourQueue";
import { authClient } from "../lib/auth-client";
import { dashboardQuery } from "../lib/dashboard";
import { Role } from "../lib/role";

// "Good morning" before noon, "Good afternoon" until 6 pm, then "Good evening" (local time).
export function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

// "1 open ticket" / "3 open tickets".
function openTickets(count: number) {
  return `${count.toLocaleString()} open ${count === 1 ? "ticket" : "tickets"}`;
}

export function HomePage() {
  const { data: session } = authClient.useSession();
  const { data: stats } = useQuery(dashboardQuery);

  return (
    <div>
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">
          {greeting(new Date().getHours())}, {session?.user.name || session?.user.email}
        </h1>
        {/* Today's workload in one sentence; nothing is shown until the numbers arrive. */}
        <p className="mt-2 min-h-6 text-muted-foreground">
          {stats &&
            `You have ${openTickets(stats.myOpenTickets)}. ${
              stats.openTickets === 1 ? "1 ticket is" : `${stats.openTickets.toLocaleString()} tickets are`
            } open across the team.`}
        </p>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <YourQueue />
        {/* Named for screen readers; on screen the numbers speak for themselves. */}
        <section aria-labelledby="dashboard-heading">
          <h2 id="dashboard-heading" className="sr-only">
            Dashboard
          </h2>
          <DashboardStats />
        </section>
      </div>

      <div className="mt-6">
        <TicketsPerDayChart />
      </div>

      {/* Admins only; the API refuses agents too. */}
      {session?.user.role === Role.Admin && (
        <div className="mt-6">
          <TeamWorkload />
        </div>
      )}
    </div>
  );
}
