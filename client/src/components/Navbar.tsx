import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Inbox, LayoutDashboard, UserCheck, Users, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { authClient } from "../lib/auth-client";
import { dashboardQuery } from "../lib/dashboard";
import { Role } from "../lib/role";
import { ThemeToggle } from "./ThemeToggle";

// Sidebar on wide screens, a bar across the top on phones.
export function Navbar() {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);
  // Open ticket count next to "Tickets". Same query (and cache) as the dashboard.
  const { data: stats } = useQuery(dashboardQuery);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
    } finally {
      // Drop cached API data (e.g. the users list) so the next user can't see it.
      queryClient.clear();
      setSigningOut(false);
      navigate("/login", { replace: true });
    }
  }

  const user = session?.user;

  return (
    <header className="border-b bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-r md:border-b-0">
      <nav className="flex h-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:flex-col md:flex-nowrap md:items-stretch md:gap-1 md:px-3 md:py-5">
        <Link
          to="/"
          className="mr-auto rounded-md px-2 text-base font-bold tracking-tight text-sidebar-primary md:mr-0 md:mb-6"
        >
          Ticket Man
        </Link>

        <div className="order-last flex w-full gap-1 md:order-none md:w-auto md:flex-col">
          <SidebarLink to="/" end icon={LayoutDashboard}>
            Dashboard
          </SidebarLink>
          <SidebarLink to="/tickets" icon={Inbox} count={stats?.openTickets}>
            Tickets
          </SidebarLink>
          <SidebarLink to="/my-tickets" icon={UserCheck} count={stats?.myOpenTickets}>
            My tickets
          </SidebarLink>
          {user?.role === Role.Admin && (
            <SidebarLink to="/users" icon={Users}>
              Users
            </SidebarLink>
          )}
        </div>

        <div className="flex items-center gap-2 md:mt-auto md:flex-col md:items-stretch md:gap-3 md:border-t md:border-sidebar-border md:pt-4">
          {user && (
            <div className="hidden min-w-0 px-2 md:block">
              <p className="truncate text-sm font-medium">{user.name || user.email}</p>
              <p className="text-xs text-muted-foreground">{user.role === Role.Admin ? "Admin" : "Agent"}</p>
            </div>
          )}
          {user && <span className="text-sm text-muted-foreground md:hidden">{user.name || user.email}</span>}
          <div className="flex items-center gap-2">
            {/* On wide screens the switch is at the top right of the page (AppLayout). */}
            <div className="md:hidden">
              <ThemeToggle />
            </div>
            {user && (
              <Button variant="outline" size="sm" onClick={handleSignOut} disabled={signingOut} className="md:flex-1">
                {signingOut ? "Signing out..." : "Sign out"}
              </Button>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
}

type SidebarLinkProps = {
  to: string;
  end?: boolean;
  icon: LucideIcon;
  // Shown on the right, e.g. the open ticket count; hidden while unknown.
  count?: number;
  children: string;
};

function SidebarLink({ to, end, icon: Icon, count, children }: SidebarLinkProps) {
  return (
    <NavLink
      to={to}
      end={end}
      className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-sidebar-accent-foreground"
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {children}
      {count !== undefined && (
        <span className="ml-auto text-xs font-medium tabular-nums">
          <span className="sr-only"> (</span>
          {count}
          <span className="sr-only"> open)</span>
        </span>
      )}
    </NavLink>
  );
}
