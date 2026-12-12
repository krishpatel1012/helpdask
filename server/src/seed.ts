// Creates the first admin user from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD.
// Safe to re-run: does nothing if a user with that email already exists.
// Run: bun run --filter server db:seed
import { auth } from "./lib/auth";
import { prisma } from "./lib/db";
import { Role } from "./lib/permissions";

const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD;
const name = process.env.SEED_ADMIN_NAME ?? "Admin";

if (!email || !password) {
  console.error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in server/.env");
  process.exit(1);
}

try {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Admin already exists: ${email} (role: ${existing.role})`);
  } else {
    // Server-side call without headers: allowed even though public sign-up is off.
    // Better Auth hashes the password and creates the credential account.
    const { user } = await auth.api.createUser({
      body: { email, password, name, role: Role.Admin, data: { emailVerified: true } },
    });
    console.log(`Created admin: ${user.email} (role: ${user.role})`);
  }
} finally {
  await prisma.$disconnect();
}
