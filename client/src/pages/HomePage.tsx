import { useCallback, useEffect, useState } from "react";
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

const MESSAGES: Record<HealthState["kind"], { text: string; className: string }> = {
  loading: {
    text: "Checking the system...",
    className: "border-gray-200 bg-gray-50 text-gray-700",
  },
  ok: {
    text: "All systems are working. The server and database are connected.",
    className: "border-green-200 bg-green-50 text-green-800",
  },
  "database-down": {
    text: "The server is running, but it cannot reach the database.",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  "server-down": {
    text: "Cannot reach the server. Make sure it is running on port 3000.",
    className: "border-red-200 bg-red-50 text-red-800",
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

  const message = MESSAGES[health.kind];

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold">Welcome, {session?.user.name || session?.user.email}</h1>

      <section className="mt-6">
        <h2 className="text-sm font-medium text-gray-500">System status</h2>
        <p role="status" className={`mt-2 rounded-md border p-4 ${message.className}`}>
          {message.text}
        </p>

        <div className="mt-3 flex items-center gap-4">
          <button
            type="button"
            onClick={() => check(new AbortController().signal)}
            disabled={health.kind === "loading"}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700 disabled:opacity-50"
          >
            Check again
          </button>
          {checkedAt && (
            <span className="text-sm text-gray-500">
              Last checked at {checkedAt.toLocaleTimeString()}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
