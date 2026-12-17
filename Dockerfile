# Production image for Railway: one service that serves the API and the built client.
# Railpack doesn't detect Bun projects, so Railway builds this Dockerfile (see railway.json).
# Two stages keep the image small: the build stage has every dependency (Vite, Tailwind,
# TypeScript, test tools); the final image has only the server's runtime dependencies,
# the server source and the built client.

# ---- Build: the client bundle and the Prisma client ----
FROM oven/bun:1.4.5-slim AS build
WORKDIR /app

# Dependencies first, so this layer is cached when only source code changes.
COPY package.json bun.lock ./
COPY client/package.json client/
COPY server/package.json server/
RUN bun install --frozen-lockfile

COPY . .

# Railway passes service variables to a Dockerfile build only through ARG.
# VITE_ variables are baked into the client bundle at build time.
ARG VITE_SENTRY_DSN
# prisma.config.ts requires DATABASE_URL_UNPOOLED; `generate` never connects, so a placeholder will do.
RUN DATABASE_URL_UNPOOLED=postgresql://build@localhost/build bun run --filter server db:generate \
  && bun run --filter client build

# ---- Runtime ----
# Debian slim, not Alpine: Prisma's migration engine and Bun's glibc build are the tested path.
FROM oven/bun:1.4.5-slim
WORKDIR /app
ENV NODE_ENV=production

# Only the server's production dependencies (includes the Prisma CLI for `db:deploy`).
# `bun install --filter server` still installs the client's packages, so the root package.json
# is cut down to the server workspace; versions still come from bun.lock.
COPY package.json bun.lock ./
COPY server/package.json server/
RUN bun -e 'const p = await Bun.file("package.json").json(); p.workspaces = ["server"]; delete p.devDependencies; await Bun.write("package.json", JSON.stringify(p))' \
  && bun install --omit dev --omit peer \
  && rm -rf /root/.bun/install/cache \
  # @prisma/client ships query engines for every database; this app only uses PostgreSQL.
  && find node_modules/.bun -path '*@prisma/client/runtime/*' \
     \( -name '*sqlserver*' -o -name '*sqlite*' -o -name '*mysql*' -o -name '*cockroachdb*' \) -delete

COPY --from=build /app/server/src server/src
COPY server/prisma server/prisma
# No tsconfig.json: Bun needs none at runtime (no path aliases), and Railway's build context may not include it.
COPY server/prisma.config.ts server/Knowledge-Base.md server/
COPY --from=build /app/client/dist client/dist

WORKDIR /app/server
# Exec form, so Bun gets SIGTERM and src/index.ts shuts down cleanly. Listens on $PORT.
CMD ["bun", "--preload", "./src/instrument.ts", "src/index.ts"]
