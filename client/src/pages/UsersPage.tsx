import { useQuery } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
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
import { Avatar } from "../components/Avatar";
import { CreateUserDialog } from "../components/CreateUserDialog";
import { DeleteUserDialog } from "../components/DeleteUserDialog";
import { EditUserDialog } from "../components/EditUserDialog";
import { Role } from "../lib/role";
import { type User, usersQuery } from "../lib/users";

const COLUMNS = ["Name", "Email", "Role", "Status", "Created"];

export function UsersPage() {
  const { data: users, isPending, isError } = useQuery(usersQuery);

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Users</h1>
          <p className="mt-1 text-sm text-muted-foreground">All admins and agents.</p>
        </div>
        <CreateUserDialog />
      </div>

      <div className="mt-6">
        {isError ? (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>Could not load the users. Please try again.</AlertDescription>
          </Alert>
        ) : users?.length === 0 ? (
          <p className="text-sm text-muted-foreground">No users yet.</p>
        ) : (
          <Table aria-label="Users" aria-busy={isPending}>
            <TableHeader>
              <TableRow>
                {COLUMNS.map((column) => (
                  <TableHead key={column}>{column}</TableHead>
                ))}
                <TableHead className="w-20">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users === undefined
                ? [0, 1, 2].map((row) => (
                    <TableRow key={row}>
                      {COLUMNS.map((column) => (
                        <TableCell key={column}>
                          <Skeleton className="h-4 w-24" />
                        </TableCell>
                      ))}
                      <TableCell />
                    </TableRow>
                  ))
                : users.map((user) => <UserRow key={user.id} user={user} />)}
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
      <TableCell className="font-medium">
        <span className="flex items-center gap-2.5">
          <Avatar name={user.name} image={user.image} />
          {user.name}
        </span>
      </TableCell>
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
      <TableCell className="text-right">
        <EditUserDialog user={user} />
        {/* Admins can't be deleted. */}
        {!isAdmin && <DeleteUserDialog user={user} />}
      </TableCell>
    </TableRow>
  );
}
