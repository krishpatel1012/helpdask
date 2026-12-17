import { DashboardStats } from "../components/DashboardStats";
import { TicketsPerDayChart } from "../components/TicketsPerDayChart";
import { authClient } from "../lib/auth-client";

export function HomePage() {
  const { data: session } = authClient.useSession();

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">
        Welcome, {session?.user.name || session?.user.email}
      </h1>

      {/* Named for screen readers; the numbers and chart speak for themselves on screen. */}
      <section className="mt-6 grid gap-6" aria-labelledby="dashboard-heading">
        <h2 id="dashboard-heading" className="sr-only">
          Dashboard
        </h2>
        <DashboardStats />
        <TicketsPerDayChart />
      </section>
    </div>
  );
}
