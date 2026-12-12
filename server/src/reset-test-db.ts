// Creates and migrates the test database, then empties all its tables.
// Run by playwright.config.ts with the variables from server/.env.test.
import { prisma } from "./lib/db";

// Safety check: this script deletes data, so only accept databases named "..._test".
for (const key of ["DATABASE_URL", "DATABASE_URL_UNPOOLED"]) {
  const url = process.env[key];
  const database = url ? new URL(url).pathname.slice(1) : "";
  if (!database.endsWith("_test")) {
    console.error(`${key} must point to a database ending in "_test" (got "${database}")`);
    process.exit(1);
  }
}

// Also creates the database if it does not exist yet.
const migrate = Bun.spawnSync(["bun", "--bun", "prisma", "migrate", "deploy"], {
  stdout: "inherit",
  stderr: "inherit",
});
if (!migrate.success) process.exit(1);

try {
  const tables = await prisma.$queryRaw<{ name: string }[]>`
    SELECT format('%I.%I', schemaname, tablename) AS name
    FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length > 0) {
    const names = tables.map((table) => table.name).join(", ");
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`);
  }
} finally {
  await prisma.$disconnect();
}
