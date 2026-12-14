import { Skeleton } from "@/components/ui/skeleton";

// Placeholder shaped like AppLayout (navbar + page), shown while the session loads.
// Uses plain divs (no <header>/<nav>) so no navigation is exposed before login is known.
export function AppSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="min-h-screen bg-background">
      <div className="border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-6">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-4 w-12" />
          </div>
          <div className="flex items-center gap-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-20" />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-5xl space-y-4 px-6 py-8">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-12 w-full max-w-xl" />
      </div>
    </div>
  );
}
