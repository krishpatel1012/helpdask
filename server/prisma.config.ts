import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Prisma CLI (migrations, studio) needs a direct, non-pooled connection.
    // The app itself uses the pooled DATABASE_URL (see src/lib/db.ts).
    url: env("DATABASE_URL_UNPOOLED"),
  },
});
