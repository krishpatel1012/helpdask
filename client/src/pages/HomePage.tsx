import { DashboardStats } from "../components/DashboardStats";
import { TicketsPerDayChart } from "../components/TicketsPerDayChart";
import { authClient } from "../lib/auth-client";

export function HomePage() {
  const { data: session } = authClient.useSession();

  return (
    <div>
      <h1 className="text-2xl font-semibold">Welcome, {session?.user.name || session?.user.email}</h1>

      <section className="mt-6" aria-labelledby="dashboard-heading">
        <h2 id="dashboard-heading" className="mb-2 text-sm font-medium text-muted-foreground">
          Dashboard
        </h2>
        <DashboardStats />
        <div className="mt-4">
          <TicketsPerDayChart />
        </div>
      </section>
    </div>
  );
}
