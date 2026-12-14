import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { CircleAlert, CircleCheck, LoaderCircle, type LucideIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "../lib/api";
import { authClient } from "../lib/auth-client";

// Shape of the JSON returned by GET /api/health on the server.
type HealthResponse = {
  status: "ok" | "error";
  database: "ok" | "unreachable";
};

type HealthState =
  | { kind: "loading" }
  | { kind: "ok" }
  | { kind: "database-down" }
  | { kind: "server-down" };

const MESSAGES: Record<
  HealthState["kind"],
  { text: string; icon: LucideIcon; variant: "default" | "destructive" }
> = {
  loading: {
    text: "Checking the system...",
    icon: LoaderCircle,
    variant: "default",
  },
  ok: {
    text: "All systems are working. The server and database are connected.",
    icon: CircleCheck,
    variant: "default",
  },
  "database-down": {
    text: "The server is running, but it cannot reach the database.",
    icon: CircleAlert,
    variant: "destructive",
  },
  "server-down": {
    text: "Cannot reach the server. Make sure it is running on port 3000.",
    icon: CircleAlert,
    variant: "destructive",
  },
};

async function fetchHealth(signal: AbortSignal): Promise<HealthState> {
  try {
    // The server answers 503 with a JSON body when the database is down,
    // so accept both 200 and 503.
    const { data } = await api.get<HealthResponse>("/health", {
      signal,
      validateStatus: (status) => status === 200 || status === 503,
    });
    // A non-JSON reply comes back as a string.
    if (typeof data !== "object" || data === null) return { kind: "server-down" };
    return data.database === "ok" ? { kind: "ok" } : { kind: "database-down" };
  } catch (err) {
    // Let TanStack Query see cancellations (page left, or a newer check started).
    if (axios.isCancel(err)) throw err;
    // Network error or another status (e.g. the proxy could not reach the server).
    return { kind: "server-down" };
  }
}

export function HomePage() {
  const { data: session } = authClient.useSession();
  const { data, isFetching, dataUpdatedAt, refetch } = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => fetchHealth(signal),
  });
  // Show "Checking..." during every check, including "Check again" and refetches.
  const health: HealthState = isFetching || !data ? { kind: "loading" } : data;

  const { text, icon: Icon, variant } = MESSAGES[health.kind];

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold">Welcome, {session?.user.name || session?.user.email}</h1>

      <section className="mt-6">
        <h2 className="text-sm font-medium text-muted-foreground">System status</h2>
        <Alert role="status" variant={variant} className="mt-2">
          <Icon className={health.kind === "loading" ? "animate-spin" : undefined} />
          <AlertDescription>{text}</AlertDescription>
        </Alert>

        <div className="mt-3 flex items-center gap-4">
          <Button
            onClick={() => refetch()}
            disabled={health.kind === "loading"}
          >
            Check again
          </Button>
          {dataUpdatedAt > 0 && (
            <span className="text-sm text-muted-foreground">
              Last checked at {new Date(dataUpdatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
