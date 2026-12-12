import { Navigate, Outlet } from "react-router";
import { authClient } from "../lib/auth-client";
import { Role } from "../lib/role";

// Layout route guard: non-admins are sent to the home page.
// Nest it under RequireAuth, which handles loading and logged-out users.
export function RequireAdmin() {
  const { data: session } = authClient.useSession();

  if (session?.user.role !== Role.Admin) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}
