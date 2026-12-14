import { Navigate, Outlet } from "react-router";
import { authClient } from "../lib/auth-client";
import { AppSkeleton } from "./AppSkeleton";

// Layout route guard: logged-out users are sent to the login page.
export function RequireAuth() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return <AppSkeleton />;
  }
  if (!session) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}
