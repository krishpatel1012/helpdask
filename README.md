# Ticket Management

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
| `bun run test:e2e:java` | Watch the Java tests run in a visible browser, then open their report |
| `bun run test:e2e:java:report` | Open the last report of the Java tests again |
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

### Java tests you can watch
`e2e-java/` (Playwright Java, TestNG, Allure) goes through the admin and agent features in a visible, maximized browser, slowly and one test at a time (two windows for the notification tests). Each test is named after its test case (`TC_ADM_05 ...`); a case that works the same for both roles runs as one of them. Each element is outlined before it is used, and every step is printed in the console. It uses the same Chromium as above, and needs a JDK 25 or later with `JAVA_HOME` set; Maven is downloaded on the first run.

It tests the site in `baseUrl` (`e2e-java/src/test/resources/config.properties`), now the **live Railway site**. Each run adds about 45 tickets and 25 agents to its real database. It closes the tickets after each test and deletes the agents at the end; if you stop it halfway, the agents of that run stay. The demo agent stays. `AUTO_RESOLVE` must be off on that site. With an empty `baseUrl` it starts a local server with `server/.env.test` and the test database instead; stop `bun run dev` first in that case.

```sh
# One-time setup for the live site: fill in its admin, a demo agent and the webhook secret
cp e2e-java/.env.example e2e-java/.env

# Runs the tests, then opens the report: steps, final screenshot and video of every test
bun run test:e2e:java

# Opens the last report again
bun run test:e2e:java:report
```

Change the speed with `slowMo` (milliseconds per action) in `e2e-java/src/test/resources/config.properties`. The report is written to `e2e-java-report/` (git-ignored).

## Deploy to Railway
The app runs as one Railway service: the server serves the API and the built client from the same domain. Railway builds the root `Dockerfile`; `railway.json` runs the migrations and the admin seed before each deploy and checks `/api/health`.

1. Push the repository to GitHub.
2. In Railway, create a project, add **PostgreSQL** (+ New > Database > PostgreSQL), then add a service from the GitHub repo.
3. In the service's **Settings > Networking**, generate a domain (e.g. `ticket-man.up.railway.app`).
4. In the service's **Variables**, set:

| Variable | Value |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `DATABASE_URL_UNPOOLED` | `${{Postgres.DATABASE_URL}}` (Railway has no pooler, so both are the same) |
| `BETTER_AUTH_URL` | `https://<your domain>` |
| `TRUSTED_ORIGINS` | `https://<your domain>` |
| `BETTER_AUTH_SECRET` | new random value: `openssl rand -base64 32` |
| `INBOUND_EMAIL_SECRET` | new random value: `openssl rand -hex 32` |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | the first admin (required: the pre-deploy step fails without them) |
| `IP_ADDRESS_HEADER` | `x-real-ip` (Railway's client IP header, for the sign-in rate limit) |
| `GROQ_API_KEY` | optional: turns on the AI features |
| `AUTO_RESOLVE` | optional: `on` to auto-resolve new tickets (needs `GROQ_API_KEY`) |
| `SENTRY_DSN`, `VITE_SENTRY_DSN` | optional: error reporting (server, client) |

`PORT` and `NODE_ENV` are set by Railway and the `Dockerfile`. Changing `VITE_SENTRY_DSN` needs a rebuild (it is baked into the client).

5. Deploy. The deploy log shows the migrations and `Created admin: ...`; the service is live when `/api/health` returns `{"status":"ok","database":"ok"}`. Sign in at `https://<your domain>`.

The email service's webhook URL is `https://<your domain>/api/webhooks/inbound-email`, with `INBOUND_EMAIL_SECRET` in the `x-webhook-secret` header.
