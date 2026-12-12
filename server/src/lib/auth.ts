import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin } from "better-auth/plugins/admin";
import { prisma } from "./db";
import { ac, Role, roles } from "./permissions";

// Browser origins allowed to call the auth API (the client app), comma-separated.
const trustedOrigins = (process.env.TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
if (trustedOrigins.length === 0) {
  throw new Error("TRUSTED_ORIGINS is not set (e.g. TRUSTED_ORIGINS=http://localhost:5180)");
}

// Reads BETTER_AUTH_SECRET and BETTER_AUTH_URL from the environment.
// No secondaryStorage, so sessions are stored in the database "session" table.
export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  // Public sign-up is off: the admin creates agent accounts (seed script / admin plugin).
  emailAndPassword: { enabled: true, disableSignUp: true },
  trustedOrigins,
  // Off in development and Playwright tests, where repeated logins would hit the limit.
  rateLimit: { enabled: process.env.NODE_ENV === "production" },
  plugins: [
    admin({
      ac,
      roles,
      defaultRole: Role.Agent,
      adminRoles: [Role.Admin],
    }),
  ],
});
