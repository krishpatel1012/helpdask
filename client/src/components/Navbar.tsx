import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Inbox, LayoutDashboard, Trash2, UserCheck, Users, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { authClient } from "../lib/auth-client";
import { dashboardQuery } from "../lib/dashboard";
import { Role } from "../lib/role";
import { NotificationBell } from "./NotificationBell";
import { ThemeToggle } from "./ThemeToggle";

// Outlined buttons on the deep ink panel.
const PANEL_BUTTON =
  "border-sidebar-border bg-transparent text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:bg-transparent dark:hover:bg-sidebar-accent";

// Sidebar on wide screens, a bar across the top on phones. A deep ink panel in both modes.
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
    <header className="bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0">
      <nav className="flex h-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:flex-col md:flex-nowrap md:items-stretch md:gap-1 md:px-3 md:py-6">
        <div className="mr-auto flex items-center gap-3 md:mr-0 md:mb-8 md:justify-between">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-md px-2 text-base font-extrabold tracking-tight text-sidebar-primary focus-visible:outline-2 focus-visible:outline-sidebar-ring"
          >
            {/* A ticket stub: the app's mark. */}
            <span
              aria-hidden
              className="grid size-7 place-items-center rounded-md bg-sidebar-marker text-xs font-extrabold text-sidebar-primary-foreground"
            >
              TM
            </span>
            Ticket Man
          </Link>
          {user && <NotificationBell className={PANEL_BUTTON} />}
        </div>

        {/* On phones the links wrap: five of them don't fit in one row. */}
        <div className="order-last flex w-full flex-wrap gap-1 md:order-none md:w-auto md:flex-col md:flex-nowrap">
          <SidebarLink to="/" end icon={LayoutDashboard}>
            Dashboard
          </SidebarLink>
          <SidebarLink to="/tickets" icon={Inbox} count={stats?.openTickets}>
            Tickets
          </SidebarLink>
          <SidebarLink to="/my-tickets?status=Open" icon={UserCheck} count={stats?.myOpenTickets}>
            My tickets
          </SidebarLink>
          {user?.role === Role.Admin && (
            <>
              <SidebarLink to="/users" icon={Users}>
                Users
              </SidebarLink>
              <SidebarLink to="/deleted-tickets" icon={Trash2}>
                Deleted tickets
              </SidebarLink>
            </>
          )}
        </div>

        <div className="flex max-w-full min-w-0 items-center gap-2 md:mt-auto md:flex-col md:items-stretch md:gap-3 md:border-t md:border-sidebar-border md:pt-4">
          {user && (
            <div className="hidden min-w-0 items-center gap-3 px-2 md:flex">
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar-accent text-sm font-bold"
              >
                {(user.name || user.email).charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{user.name || user.email}</p>
                <p className="text-xs text-sidebar-muted">{user.role === Role.Admin ? "Admin" : "Agent"}</p>
              </div>
            </div>
          )}
          {user && <span className="min-w-0 truncate text-sm text-sidebar-muted md:hidden">{user.name || user.email}</span>}
          <div className="flex items-center gap-2">
            {/* On wide screens the switch is at the top right of the page (AppLayout). */}
            <div className="md:hidden">
              <ThemeToggle className={PANEL_BUTTON} />
            </div>
            {user && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleSignOut}
                disabled={signingOut}
                className={`md:flex-1 ${PANEL_BUTTON}`}
              >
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
      className="relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground md:aria-[current=page]:before:absolute md:aria-[current=page]:before:inset-y-2 md:aria-[current=page]:before:-left-3 md:aria-[current=page]:before:w-1 md:aria-[current=page]:before:rounded-r md:aria-[current=page]:before:bg-sidebar-marker"
    >
      <Icon className="hidden size-4 shrink-0 md:block" aria-hidden />
      {children}
      {count !== undefined && (
        <span className="ml-auto rounded-full bg-sidebar-accent px-2 py-0.5 text-xs font-semibold tabular-nums text-sidebar-foreground">
          <span className="sr-only"> (</span>
          {count}
          <span className="sr-only"> open)</span>
        </span>
      )}
    </NavLink>
  );
}
