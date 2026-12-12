import { CircleAlert, CircleCheck, LoaderCircle, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
    const res = await fetch("/api/health", { signal });
    // The server answers 503 with a JSON body when the database is down,
    // so read the body for both 200 and 503.
    const data = (await res.json()) as HealthResponse;
    return data.database === "ok" ? { kind: "ok" } : { kind: "database-down" };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    // Network error or a non-JSON reply (e.g. the proxy could not reach the server).
    return { kind: "server-down" };
  }
}

export function HomePage() {
  const { data: session } = authClient.useSession();
  const [health, setHealth] = useState<HealthState>({ kind: "loading" });
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);

  const check = useCallback((signal: AbortSignal) => {
    setHealth({ kind: "loading" });
    fetchHealth(signal)
      .then((result) => {
        setHealth(result);
        setCheckedAt(new Date());
      })
      .catch(() => {
        // Request was cancelled (component unmounted or a newer check started).
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    check(controller.signal);
    return () => controller.abort();
  }, [check]);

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
            onClick={() => check(new AbortController().signal)}
            disabled={health.kind === "loading"}
          >
            Check again
          </Button>
          {checkedAt && (
            <span className="text-sm text-muted-foreground">
              Last checked at {checkedAt.toLocaleTimeString()}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
