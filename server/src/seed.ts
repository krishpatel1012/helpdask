// Creates the first admin user from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD, and the "AI" agent
// that auto-resolve assigns tickets to (see lib/ai-agent.ts).
// Safe to re-run: does nothing for users that already exist.
// Run: bun run --filter server db:seed
import { AI_AGENT_EMAIL, AI_AGENT_ID, AI_AGENT_NAME } from "./lib/ai-agent";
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

  // A plain user row with no account (no password), so nobody can sign in as it.
  await prisma.user.upsert({
    where: { id: AI_AGENT_ID },
    update: {},
    create: {
      id: AI_AGENT_ID,
      name: AI_AGENT_NAME,
      email: AI_AGENT_EMAIL,
      emailVerified: true,
      role: Role.Agent,
    },
  });
  console.log(`AI agent ready: ${AI_AGENT_EMAIL}`);
} finally {
  await prisma.$disconnect();
}
