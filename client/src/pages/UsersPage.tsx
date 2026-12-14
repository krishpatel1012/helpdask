import { CircleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Role } from "../lib/role";
import { fetchUsers, type User } from "../lib/users";

type UsersState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "loaded"; users: User[] };

const COLUMNS = ["Name", "Email", "Role", "Status", "Created"];

export function UsersPage() {
  const [state, setState] = useState<UsersState>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetchUsers(controller.signal)
      .then((users) => setState({ kind: "loaded", users }))
      .catch((err) => {
        // Ignore cancelled requests (the page was left before the reply came).
        if (!controller.signal.aborted) {
          console.error(err);
          setState({ kind: "error" });
        }
      });
    return () => controller.abort();
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-semibold">Users</h1>
      <p className="mt-1 text-sm text-muted-foreground">All admins and agents.</p>

      <div className="mt-6">
        {state.kind === "error" ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>Could not load the users. Please try again.</AlertDescription>
          </Alert>
        ) : state.kind === "loaded" && state.users.length === 0 ? (
          <p className="text-sm text-muted-foreground">No users yet.</p>
        ) : (
          <Table aria-label="Users" aria-busy={state.kind === "loading"}>
            <TableHeader>
              <TableRow>
                {COLUMNS.map((column) => (
                  <TableHead key={column}>{column}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.kind === "loading"
                ? [0, 1, 2].map((row) => (
                    <TableRow key={row}>
                      {COLUMNS.map((column) => (
                        <TableCell key={column}>
                          <Skeleton className="h-4 w-24" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                : state.users.map((user) => <UserRow key={user.id} user={user} />)}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}

function UserRow({ user }: { user: User }) {
  const isAdmin = user.role === Role.Admin;
  return (
    <TableRow>
      <TableCell className="font-medium">{user.name}</TableCell>
      <TableCell>{user.email}</TableCell>
      <TableCell>
        <Badge variant={isAdmin ? "default" : "secondary"}>{isAdmin ? "Admin" : "Agent"}</Badge>
      </TableCell>
      <TableCell>
        {user.banned ? (
          <Badge variant="destructive">Disabled</Badge>
        ) : (
          <Badge variant="outline">Active</Badge>
        )}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {new Date(user.createdAt).toLocaleDateString()}
      </TableCell>
    </TableRow>
  );
}
