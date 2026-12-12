import { Navigate, Outlet } from "react-router";
import { authClient } from "../lib/auth-client";

// Layout route guard: logged-out users are sent to the login page.
export function RequireAuth() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return <p className="p-8 text-sm text-muted-foreground">Loading...</p>;
  }
  if (!session) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}
