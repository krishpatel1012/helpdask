import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { authClient } from "../lib/auth-client";
import { Role } from "../lib/role";
import { ThemeToggle } from "./ThemeToggle";

const NAV_LINK =
  "text-sm text-muted-foreground hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground";

export function Navbar() {
  const { data: session } = authClient.useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [signingOut, setSigningOut] = useState(false);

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
    <header className="border-b bg-background">
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
        <div className="flex items-center gap-6">
          <Link to="/" className="text-lg font-semibold hover:text-foreground/80">
            Ticket Man
          </Link>
          <NavLink
            to="/tickets"
            className={NAV_LINK}
          >
            Tickets
          </NavLink>
          {user?.role === Role.Admin && (
            <NavLink
              to="/users"
              className={NAV_LINK}
            >
              Users
            </NavLink>
          )}
        </div>
        <div className="flex items-center gap-4">
          <ThemeToggle />
          {user && (
            <>
              <span className="text-sm text-muted-foreground">{user.name || user.email}</span>
              <Button variant="outline" onClick={handleSignOut} disabled={signingOut}>
                {signingOut ? "Signing out..." : "Sign out"}
              </Button>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
