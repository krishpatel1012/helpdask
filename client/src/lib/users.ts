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

export async function fetchUsers(signal: AbortSignal): Promise<User[]> {
  const res = await fetch("/api/users", { signal });
  if (!res.ok) throw new Error(`GET /api/users failed: ${res.status}`);
  const data = (await res.json()) as { users: User[] };
  return data.users;
}
