import type { IncomingHttpHeaders } from "node:http";
import { isAPIError } from "better-auth/api";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../../lib/auth";
import { prisma } from "../../lib/db";
import { Role } from "../../lib/permissions";
import type { CreateUserInput, UpdateUserInput } from "./users.schema";

// The only user fields sent to the client: never passwords, sessions or accounts.
const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  banned: true,
  createdAt: true,
} as const;

// Thrown by createUser / updateUser when another user already has the email.
export class EmailTakenError extends Error {
  constructor() {
    super("A user with this email already exists.");
  }
}

// Thrown by updateUser when no user has the id.
export class UserNotFoundError extends Error {
  constructor() {
    super("User not found.");
  }
}

function isEmailTakenError(error: unknown) {
  return isAPIError(error) && String(error.body?.code ?? "").startsWith("USER_ALREADY_EXISTS");
}

// All admins and agents, oldest first.
export function listUsers() {
  return prisma.user.findMany({ select: userSelect, orderBy: { createdAt: "asc" } });
}

// Creates an agent. `headers` are the admin's request headers: Better Auth checks
// that session's permissions, hashes the password and creates the credential account.
export async function createUser(
  { name, email, password }: CreateUserInput,
  headers: IncomingHttpHeaders,
) {
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new EmailTakenError();
  }

  try {
    const { user } = await auth.api.createUser({
      body: { name, email, password, role: Role.Agent },
      headers: fromNodeHeaders(headers),
    });
    return await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: userSelect });
  } catch (error) {
    // Another request created the same email between the check and here.
    if (isEmailTakenError(error)) {
      throw new EmailTakenError();
    }
    throw error;
  }
}

// Updates name and email (not the role), and sets a new password when one is given
// (no password = keep the current one). `currentUserId` is the admin making the change.
export async function updateUser(
  id: string,
  { name, email, password }: UpdateUserInput,
  currentUserId: string,
  headers: IncomingHttpHeaders,
) {
  if (!(await prisma.user.findUnique({ where: { id }, select: { id: true } }))) {
    throw new UserNotFoundError();
  }

  const owner = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (owner && owner.id !== id) throw new EmailTakenError();

  // Better Auth's admin endpoints check the admin's permissions for each change.
  const authHeaders = fromNodeHeaders(headers);
  try {
    await auth.api.adminUpdateUser({
      body: { userId: id, data: { name, email } },
      headers: authHeaders,
    });
  } catch (error) {
    // Another request took the email between the check and here.
    if (isEmailTakenError(error)) throw new EmailTakenError();
    throw error;
  }

  if (password) {
    await auth.api.setUserPassword({ body: { userId: id, newPassword: password }, headers: authHeaders });
    // Log the user out everywhere, so only the new password works from now on.
    // Not for admins changing their own password: that would end the current session.
    if (id !== currentUserId) {
      await auth.api.revokeUserSessions({ body: { userId: id }, headers: authHeaders });
    }
  }

  return prisma.user.findUniqueOrThrow({ where: { id }, select: userSelect });
}
