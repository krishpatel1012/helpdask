import { Outlet } from "react-router";
import { Navbar } from "./Navbar";

// Shared layout for logged-in pages: navbar on top, page content below.
export function AppLayout() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
