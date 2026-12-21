import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Inbox, LayoutDashboard, Trash2, UserCheck, Users, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { authClient } from "../lib/auth-client";
import { dashboardQuery } from "../lib/dashboard";
import { Role } from "../lib/role";
import { Avatar } from "./Avatar";
import { APP_NAME, Logo } from "./Logo";
import { NotificationBell } from "./NotificationBell";
import { PhotoDialog } from "./PhotoDialog";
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
            <Logo className="size-9 shrink-0" />
            {/* Two lines in the sidebar, where it shares the row with the bell. */}
            <span className="leading-tight">{APP_NAME}</span>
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
            <PhotoDialog
              user={{ name: user.name || user.email, image: user.image }}
              trigger={
                <button
                  type="button"
                  title="Change your photo"
                  className="group flex min-w-0 cursor-pointer items-center gap-2 rounded-md p-1 text-left hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-ring md:gap-3 md:px-2 md:py-1.5"
                />
              }
            >
              <span className="relative shrink-0">
                <Avatar
                  name={user.name || user.email}
                  image={user.image}
                  className="bg-sidebar-accent text-sidebar-foreground"
                />
                <span
                  aria-hidden
                  className="absolute inset-0 grid place-items-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  <Camera className="size-4" />
                </span>
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{user.name || user.email}</span>
                <span className="hidden text-xs text-sidebar-muted md:block">
                  {user.role === Role.Admin ? "Admin" : "Agent"}
                </span>
              </span>
              <span className="sr-only">Change your photo</span>
            </PhotoDialog>
          )}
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
