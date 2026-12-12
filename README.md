# Ticket Man

AI-assisted support ticket system. See `project-scope.md`, `tech-stack.md` and `implementation-plan.md`.

## Structure
```
server   Express 5 API on Bun, Prisma + PostgreSQL
client   React app with Vite and Tailwind CSS
```

## Requirements
- [Bun](https://bun.com)
- PostgreSQL 17, either with Docker (`docker compose`) or installed locally

The Prisma CLI runs with Bun (`bun --bun prisma ...`), so Node.js is not required. Prisma 7's install script needs Node.js 20.19 or newer; if your Node is older, install Prisma with `bun add -d --ignore-scripts prisma@<version>`.

## First-time setup
```sh
# 1. Install dependencies for all apps
bun install

# 2. Start PostgreSQL (skip if you use a local install)
bun run db:up

# 3. Create the server's environment file and edit it if needed
cp server/.env.example server/.env

# 4. Generate the Prisma client
bun run --filter server db:generate
```

## Run in development
```sh
bun run dev
```
- Client: http://localhost:5180
- API: http://localhost:3000 (the client reaches it through `/api`)
- Health check: http://localhost:5180/api/health should return `{"status":"ok","database":"ok"}`

## Useful commands
| Command | What it does |
|---|---|
| `bun run dev` | Start the server and client together |
| `bun run typecheck` | Type-check client and server |
| `bun run build` | Build client and server |
| `bun run test:e2e` | Run the Playwright tests |
| `bun run test:e2e:ui` | Run the Playwright tests in UI mode |
| `bun run --filter server db:migrate` | Create and apply a database migration |
| `bun run --filter server db:studio` | Open Prisma Studio to browse data |
| `bun run db:down` | Stop the Docker database |

## End-to-end tests
Playwright tests go in `e2e/`. They use a separate database, which is created on the first run and emptied before every run, so development data is not touched.

```sh
# One-time setup: create the test environment file, set your PostgreSQL password in it, install the browser
cp server/.env.test.example server/.env.test
bunx playwright install chromium

bun run test:e2e
```
