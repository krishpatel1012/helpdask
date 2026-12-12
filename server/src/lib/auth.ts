import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./db";

// Reads BETTER_AUTH_SECRET and BETTER_AUTH_URL from the environment.
// No secondaryStorage, so sessions are stored in the database "session" table.
export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: { enabled: true },
  trustedOrigins: ["http://localhost:5180"], // Vite dev client
});
