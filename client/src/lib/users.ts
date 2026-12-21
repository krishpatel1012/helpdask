import { queryOptions } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { z } from "zod";
import { api } from "./api";
import type { Role } from "./role";

// One user as returned by GET /api/users (see server/src/modules/users/users.service.ts).
export type User = {
  id: string;
  name: string;
  email: string;
  role: Role | null;
  banned: boolean | null;
  // The address of their photo, null without one.
  image: string | null;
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

// Keep in sync with createUserSchema in server/src/modules/users/users.schema.ts.
export const createUserSchema = z.object({
  name: z.string().trim().min(3, { error: "Name must be at least 3 characters." }),
  email: z
    .string()
    .trim()
    .min(1, { error: "Email is required." })
    .pipe(z.email({ error: "Enter a valid email address." })),
  password: z
    .string()
    .min(8, { error: "Password must be at least 8 characters." })
    .max(128, { error: "Password must be at most 128 characters." })
    .refine((value) => value.trim() !== "", { error: "Password can't be only spaces." }),
});

export type CreateUserValues = z.infer<typeof createUserSchema>;

// The message for a 409 from POST / PATCH /api/users: the server says whether the email
// belongs to a deleted user (who is not in the list). Keep in sync with EMAIL_TAKEN and
// EMAIL_OF_DELETED_USER in server/src/modules/users/users.service.ts.
export function emailTakenMessage(error: unknown) {
  const message = isAxiosError<{ error?: unknown }>(error) ? error.response?.data?.error : undefined;
  return typeof message === "string" ? message : "A user with this email already exists.";
}

// POST /api/users: creates an agent. Rejects with status 409 when the email is taken.
export async function createUser(values: CreateUserValues): Promise<User> {
  const { data } = await api.post<{ user: User }>("/users", values);
  return data.user;
}

// Keep in sync with updateUserSchema in server/src/modules/users/users.schema.ts.
// The form always holds a string password; empty means "keep the current password".
export const updateUserSchema = z.object({
  name: createUserSchema.shape.name,
  email: createUserSchema.shape.email,
  password: z
    .string()
    .refine((value) => value === "" || value.length >= 8, {
      error: "Password must be at least 8 characters.",
    })
    .max(128, { error: "Password must be at most 128 characters." })
    .refine((value) => value === "" || value.trim() !== "", {
      error: "Password can't be only spaces.",
    }),
});

export type UpdateUserValues = z.infer<typeof updateUserSchema>;

// PATCH /api/users/:id. Leaves `password` out when it is empty, so it is not changed.
// Rejects with status 409 when the email is taken.
export async function updateUser(id: string, { password, ...values }: UpdateUserValues) {
  const body = password ? { ...values, password } : values;
  const { data } = await api.patch<{ user: User }>(`/users/${id}`, body);
  return data.user;
}

// DELETE /api/users/:id: soft-deletes the user (they can no longer sign in).
// Rejects with status 400 for admins, who can't be deleted.
export async function deleteUser(id: string) {
  await api.delete(`/users/${id}`);
}
