import type { IncomingHttpHeaders } from "node:http";
import { isAPIError } from "better-auth/api";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../../lib/auth";
import { AI_AGENT_ID } from "../../lib/ai-agent";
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
  // The photo's address, not the picture.
  image: true,
  createdAt: true,
} as const;

// Keep in sync with emailTakenMessage in client/src/lib/users.ts.
export const EMAIL_TAKEN = "A user with this email already exists.";
// Deleted users keep their row and email (soft delete), so the email stays taken. Said
// separately, because a deleted user is not in the Users list.
export const EMAIL_OF_DELETED_USER =
  "This email belonged to a deleted user and can't be used again.";

// Thrown by createUser / updateUser when another user, deleted or not, already has the email.
export class EmailTakenError extends Error {
  constructor(byDeletedUser = false) {
    super(byDeletedUser ? EMAIL_OF_DELETED_USER : EMAIL_TAKEN);
  }
}

// Thrown by updateUser / deleteUser when no user has the id, or the user is deleted.
export class UserNotFoundError extends Error {
  constructor() {
    super("User not found.");
  }
}

// Thrown by deleteUser for admin accounts (this also stops admins deleting themselves).
export class CannotDeleteAdminError extends Error {
  constructor() {
    super("Admins can't be deleted.");
  }
}

function isEmailTakenError(error: unknown) {
  return isAPIError(error) && String(error.body?.code ?? "").startsWith("USER_ALREADY_EXISTS");
}

// All admins and agents that are not deleted, oldest first. Not the AI agent: it isn't a person
// to manage.
export function listUsers() {
  return prisma.user.findMany({
    where: { deletedAt: null, id: { not: AI_AGENT_ID } },
    select: userSelect,
    orderBy: { createdAt: "asc" },
  });
}

// Creates an agent. `headers` are the admin's request headers: Better Auth checks
// that session's permissions, hashes the password and creates the credential account.
export async function createUser(
  { name, email, password }: CreateUserInput,
  headers: IncomingHttpHeaders,
) {
  const owner = await prisma.user.findUnique({ where: { email }, select: { deletedAt: true } });
  if (owner) throw new EmailTakenError(!!owner.deletedAt);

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
  if (id === AI_AGENT_ID) throw new UserNotFoundError();
  const existing = await prisma.user.findUnique({ where: { id }, select: { deletedAt: true } });
  if (!existing || existing.deletedAt) throw new UserNotFoundError();

  const owner = await prisma.user.findUnique({
    where: { email },
    select: { id: true, deletedAt: true },
  });
  if (owner && owner.id !== id) throw new EmailTakenError(!!owner.deletedAt);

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

// Soft delete: marks the user as deleted, ends all their sessions, unassigns their tickets
// and deletes their notifications and photo. The row (and its email) stays in the database. Admins can't be deleted.
export async function deleteUser(id: string) {
  if (id === AI_AGENT_ID) throw new UserNotFoundError();
  const user = await prisma.user.findUnique({
    where: { id },
    select: { role: true, deletedAt: true },
  });
  if (!user || user.deletedAt) throw new UserNotFoundError();
  if (user.role === Role.Admin) throw new CannotDeleteAdminError();

  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { deletedAt: new Date(), image: null } }),
    prisma.userPhoto.deleteMany({ where: { userId: id } }),
    prisma.session.deleteMany({ where: { userId: id } }),
    // Their tickets go back to Unassigned, so someone else picks them up.
    prisma.ticket.updateMany({ where: { assignedToId: id }, data: { assignedToId: null } }),
    // They can't sign in any more, so their notifications have no reader.
    prisma.notification.deleteMany({ where: { userId: id } }),
  ]);
}
