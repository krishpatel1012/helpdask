import { queryOptions } from "@tanstack/react-query";
import { api } from "./api";
import type { Role } from "./role";

// One user as returned by GET /api/users (see server/src/routes/users.ts).
export type User = {
  id: string;
  name: string;
  email: string;
  role: Role | null;
  banned: boolean | null;
  createdAt: string;
};

// Rejects on a non-2xx status, and with a CanceledError when `signal` aborts.
export async function fetchUsers(signal: AbortSignal): Promise<User[]> {
  const { data } = await api.get<{ users: User[] }>("/users", { signal });
  return data.users;
}

// Use with useQuery. Invalidate ["users"] after creating or changing a user.
export const usersQuery = queryOptions({
  queryKey: ["users"],
  queryFn: ({ signal }) => fetchUsers(signal),
});
