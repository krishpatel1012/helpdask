import { Skeleton } from "@/components/ui/skeleton";

// Placeholder shaped like AppLayout (sidebar + page), shown while the session loads.
// Uses plain divs (no <header>/<nav>) so no navigation is exposed before login is known.
export function AppSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="min-h-screen bg-background md:flex">
      <div className="flex items-center justify-between border-b bg-sidebar px-4 py-3 md:h-screen md:w-60 md:flex-col md:items-stretch md:justify-start md:gap-3 md:border-r md:border-b-0 md:px-5 md:py-5">
        <Skeleton className="h-6 w-28 md:mb-5" />
        <Skeleton className="hidden h-7 w-full md:block" />
        <Skeleton className="hidden h-7 w-full md:block" />
        <Skeleton className="h-8 w-20 md:mt-auto md:w-full" />
      </div>
      <div className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 py-6 sm:px-8 sm:py-8">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-12 w-full max-w-xl" />
      </div>
    </div>
  );
}
