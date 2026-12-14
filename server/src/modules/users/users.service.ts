import type { IncomingHttpHeaders } from "node:http";
import { isAPIError } from "better-auth/api";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../../lib/auth";
import { prisma } from "../../lib/db";
import { Role } from "../../lib/permissions";
import type { CreateUserInput } from "./users.schema";

// The only user fields sent to the client: never passwords, sessions or accounts.
const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  banned: true,
  createdAt: true,
} as const;

// Thrown by createUser when another user already has the email.
export class EmailTakenError extends Error {
  constructor() {
    super("A user with this email already exists.");
  }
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
    if (isAPIError(error) && String(error.body?.code ?? "").startsWith("USER_ALREADY_EXISTS")) {
      throw new EmailTakenError();
    }
    throw error;
  }
}
