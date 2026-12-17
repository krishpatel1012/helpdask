import { Outlet } from "react-router";
import { Navbar } from "./Navbar";
import { ThemeToggle } from "./ThemeToggle";

// Shared layout for logged-in pages: sidebar on the left (a top bar on phones), page on the right.
export function AppLayout() {
  return (
    <div className="min-h-screen bg-background md:flex">
      <Navbar />
      <main className="min-w-0 flex-1">
        {/* Light / dark switch, top right on wide screens (on phones it's in the top bar). */}
        <div className="hidden justify-end px-8 pt-4 md:flex">
          <ThemeToggle />
        </div>
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8 md:pt-4">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
