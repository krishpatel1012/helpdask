# Ticket Man

AI-assisted support ticket system (internship project). Emails become tickets; AI classifies, summarizes and suggests replies; agents manage tickets.

Planning docs: `project-scope.md`, `tech-stack.md`, `implementation-plan.md` (index), `phases/phase-NN-*.md` (task checklists). Tick tasks in the phase file and update the status table in `implementation-plan.md` when work is done.

## Documentation: always use Context7
Before writing code, config or commands that use a library, framework, SDK or CLI (Bun, Express, React, Vite, Tailwind, Prisma, Better Auth, pg-boss, Anthropic SDK, etc.), fetch current docs with the Context7 MCP:
1. `resolve-library-id` with the library name.
2. `query-docs` with the chosen ID, one topic per query.

Do this even for well-known libraries. Versions here are newer than most training data (Prisma 7, Express 5, TypeScript 7, Vite 8, Tailwind 4, React 19).

## Stack
- Bun workspaces: `client/` (React + Vite + Tailwind) and `server/` (Express 5 + Prisma 7 + PostgreSQL)
- Auth: Better Auth, email + password, **database sessions** (not Auth.js: its Credentials provider only supports JWT). Mount its handler at `/api/auth/*splat` before `express.json()`. Public sign-up is off. Roles: use the `Role` enum in `server/src/lib/permissions.ts`, not strings. Allowed client origins come from `TRUSTED_ORIGINS`. Protect API routes with `requireAuth` (`server/src/middleware/require-auth.ts`, sets `res.locals.user`) and pages by nesting them under `RequireAuth` in `client/src/App.tsx`.
- Server modules: each feature's endpoints live in `server/src/modules/<feature>/` (see `modules/users/`): `<feature>.routes.ts` (Express router: guards, Zod parsing, status codes only), `<feature>.schema.ts` (Zod schemas), `<feature>.service.ts` (Prisma / Better Auth calls, explicit `select`, throws typed errors such as `EmailTakenError` that the router maps to status codes), and `index.ts` exporting the router, mounted in `server/src/app.ts`. Small non-feature routes (`health`, `me`) stay in `server/src/routes/`.
- Admin-only features need both guards: `requireAuth, requireAdmin` on the API router (`server/src/middleware/require-admin.ts`, 403 for agents; see `server/src/modules/users/users.routes.ts`) and the page nested under `RequireAdmin` in `client/src/App.tsx`. Hiding a navbar link is not protection.
- API responses: query with an explicit Prisma `select` so only whitelisted fields leave the server (never passwords, sessions or accounts). The e2e tests assert the exact keys of each response, so a new field fails a test and gets reviewed.
- UI: shadcn/ui (Base UI, default `nova` style, neutral theme) in `client/src/components/ui`. Use these components and theme tokens (`bg-background`, `text-muted-foreground`) rather than raw colors. Add more from `client/` with `bunx --bun shadcn@latest add <name>`. `@/` maps to `client/src`.
- Tables: TanStack Table v9 (`@tanstack/react-table`: `useTable` + `tableFeatures`, not v8's `useReactTable`) rendered with the shadcn `Table` components. Filtering, sorting and pagination happen on the server: `manualSorting` / `manualFiltering` / `manualPagination` (+ `rowCount` from the response's `total`), the filters, sort and page are kept in the URL (`?subject=&sender=&category=&status=&sortBy=&sortOrder=&page=&pageSize=`; changing a filter or the sort removes `page`) and sent as query params, which the server validates with Zod (whitelisted sort fields, `TicketStatus` enum, text max 200, `pageSize` 1–100, default 20). `GET /api/tickets` returns `{ tickets, total }`. Text filters use `DebouncedInput` (`client/src/components/DebouncedInput.tsx`) so typing sends one request. Prisma `contains` doesn't escape `%` / `_`: escape them (see `literal()` in `tickets.service.ts`) (see `TicketsPage.tsx` and `server/src/modules/tickets/tickets.schema.ts`).
- Ticket detail: clicking a subject opens `/tickets/:id` (`TicketDetailPage.tsx`), passing the list's search string as Link `state.from` so "Back to tickets" keeps filters. `GET /api/tickets/:id` returns `{ ticket }` with `ticketDetailSelect` (list fields + `body`, `updatedAt`, `assignedTo: { id, name } | null`); an invalid or unknown id is 404 `{ error: "Ticket not found." }`. The category is shown, not edited there.
- Assignment: `Ticket.assignedToId` (null = Unassigned). Any admin or agent can (re)assign any ticket from the detail page's "Assigned to" select, which saves at once via `PATCH /api/tickets/:id` `{ assignedToId: string | null }` (unknown / deleted user → 400 `fields.assignedToId`). Options come from `GET /api/tickets/assignees` (non-deleted admins and agents, `{ id, name }` only; client key `["users", "assignees"]` so user changes refresh it). The route is declared before `/:id`.
- Loading states: shadcn `Skeleton` shaped like the content, not spinners or "Loading..." text (see the table rows in `UsersPage.tsx` and `client/src/components/AppSkeleton.tsx`). Give the placeholder `role="status"` and an `aria-label` so screen readers and tests can find it.
- Validation: always use **Zod** to validate data, never hand-written checks.
  - Server: every route that reads `req.body`, `req.query` or `req.params` validates it with a Zod schema (`safeParse`) before using it. Invalid input → `400 { error: "Invalid input", fields: { <field>: <message> } }`. Use the parsed data, not `req.body`. See `server/src/modules/users/users.schema.ts`.
  - Client: forms validate with a Zod schema kept next to the API call in `client/src/lib/<resource>.ts` (e.g. `createUserSchema` in `client/src/lib/users.ts`).
  - The client and server schemas must have the same rules and messages; each has a "Keep in sync" comment pointing to the other. The server check is the one that protects the data.
- Forms: react-hook-form + Zod (`zodResolver`) with shadcn `Field` / `FieldLabel` / `Input` / `FieldError`; request-level errors go in a destructive `Alert`. Copy the pattern in `client/src/pages/LoginPage.tsx`.
- Data fetching: always use **axios** for HTTP calls and **TanStack Query** (`@tanstack/react-query`) for server state. Don't use `fetch`, and don't load data in `useEffect` + `useState`.
  - Call our API through the shared axios instance `api` in `client/src/lib/api.ts` (base URL `/api`, so write `api.get("/users")`). Don't call `axios.get` directly or create other instances.
  - Reads: `useQuery`. Put the fetch function and its `queryOptions` (query key + `queryFn`) together in `client/src/lib/<resource>.ts`, like `fetchUsers` / `usersQuery` in `client/src/lib/users.ts`. Pass the query's `signal` to axios so leaving a page cancels the request.
  - Writes (create, update, delete): `useMutation`, then `queryClient.invalidateQueries({ queryKey: [...] })` to refresh the affected lists.
  - Use the query's `isPending` / `isError` for loading and error UI (skeletons, destructive `Alert`).
  - The `QueryClient` and its defaults (retry once, never on 4xx) are in `client/src/lib/query-client.ts`; sign-out clears its cache. Better Auth calls (`authClient`) are the exception: they keep using the auth client.
- Inbound email: `POST /api/webhooks/inbound-email` (`server/src/modules/inbound-email/`) turns each email into a new Open `Ticket`. No email service is chosen yet, so it takes our own JSON format: `{ from: { email, name? }, subject?, text?, html?, category? }`; `category` (a `TicketCategory` value) is the one the sender chose, e.g. on a support form, and is saved on the ticket. When a service is chosen, add an adapter that maps its webhook payload to this format. The caller must send `INBOUND_EMAIL_SECRET` in the `x-webhook-secret` header (the server won't start without it); it is mounted before `express.json()` with its own 2 MB JSON parser. No sessions: never add `requireAuth` to it. Try it locally with `bun run --filter server email:simulate -- --from a@b.com --subject "..." --text "..."` (needs `bun run dev`).
- AI: Claude API via `@anthropic-ai/sdk`. Background jobs: pg-boss.

## Commands (run from the project root)
- `bun run dev`: start client (http://localhost:5180) and server (http://localhost:3000)
- `bun run typecheck` / `bun run build`
- `bun run --filter server db:generate | db:migrate | db:studio | db:seed` (seed creates the admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`); `db:seed:tickets` adds 100 sample tickets to try the ticket list (`-- --reset` recreates them)
- `bun run test`: client component tests (Vitest + React Testing Library + happy-dom). Name them `*.test.tsx` next to the component (e.g. `client/src/pages/UsersPage.test.tsx`). Render with `renderWithQueryClient` from `client/src/test/render.tsx` and mock HTTP with `vi.spyOn(api, "get")`. While writing tests: `bun run --filter client test:watch` re-runs on change; `bun run --filter client test:ui` opens the Vitest UI in the browser.
- `bun run test:e2e` / `bun run test:e2e:ui`: Playwright tests in `e2e/` (config in `playwright.config.ts`). It starts its own client (5190) and server (3100) using `server/.env.test`, and empties and re-seeds the separate `helpdesk_test` database before every run.

## Project-specific gotchas
- Node on this machine is 20.18, too old for Vite and Prisma 7. Run them with Bun: scripts use `bun --bun vite` and `bun --bun prisma`. Keep it that way.
- The Prisma CLI is pinned to `7.10.1` to match `@prisma/client`; `bun add prisma` resolves an 8.x release candidate. Install with `--ignore-scripts` (its preinstall check needs Node 20.19+).
- Prisma 7: the DB URL lives in `server/prisma.config.ts` (uses `DATABASE_URL_UNPOOLED`), not in `schema.prisma`. The app uses `DATABASE_URL` through `@prisma/adapter-pg`. The generated client goes in `server/src/generated/prisma` (git-ignored).
- The client uses a fixed port 5180 with `strictPort` (5173–5175 are used by other local apps). Vite proxies `/api` to the server, so there's no CORS setup.
- shadcn components import `cn` from the `cn` npm package (shadcn's official replacement for `clsx` + `tailwind-merge`); don't add those two.
- The `@/` alias is set in both `client/tsconfig.json` and `client/vite.config.ts`; keep them in sync. No `baseUrl`.
- Chrome's autofill background is `!important`; the `input:autofill` rule in `client/src/index.css` hides it for all inputs.
- Forms inside a shadcn `Dialog`: use `mode: "onSubmit", reValidateMode: "onChange"`, not `onTouched`. Closing the dialog blurs the focused field, which would validate it and show an error. Put the form in its own component inside `DialogContent` so it starts empty each time it opens (see `client/src/components/CreateUserDialog.tsx`).
- Express 5 forwards errors from async handlers to the error middleware automatically.
- Better Auth rate limiting is on only when `NODE_ENV=production` (set by the server's `start` script; a host using another start command must set it). It covers `/api/auth/*` only, not our own routes. At deployment, check that the host sends the client IP in `x-forwarded-for` or set `advanced.ipAddress` in `auth.ts`; otherwise all users share one limit (3 sign-ins per 10 seconds).
- Playwright: `server/.env.test` is git-ignored; create it from `server/.env.test.example`. `server/src/reset-test-db.ts` deletes data and only accepts databases ending in `_test`; keep that check. Keep `reuseExistingServer: false` (a running server may use the dev database), `workers: 1` (tests share one database) and `NODE_ENV: "development"` for the test server (`test` turns off Better Auth's origin checks).
- Vitest runs with `bun --bun` (Node 20.18 is too old) and uses happy-dom, not jsdom: jsdom 31 crashes under Bun (`undiciInterceptors.decompress is not a function`). Vitest globals are off, so import `describe`/`it`/`expect`/`vi` from `vitest`; `client/src/test/setup.ts` registers Testing Library's cleanup.
- Vite 8 allows one dev server per project: `bun run test:e2e` fails to start its client ("Found another Vite dev process") while `bun run dev` is running. Stop the dev server first.
- `API_URL` overrides the Vite proxy target (default `http://localhost:3000`); only Playwright sets it.

## Decisions so far
- Ticket statuses: Open, Resolved, Closed. Categories: General question, Technical question, Refund request (`TicketCategory` enum `GeneralQuestion` / `TechnicalQuestion` / `RefundRequest`; display labels in `client/src/lib/tickets.ts`). `category` comes from the sender (inbound email `category`); agents can't change it on the detail page. Without one it is null until the AI (Phase 8) sets it; the list shows "Uncategorized" (there is no filter for it), and sorting by category puts them last.
- The system is deployed with one admin (seed script); the admin creates agents. Students don't log in.
- Users are soft-deleted: `DELETE /api/users/:id` sets `user.deletedAt` and removes their sessions and unassigns their tickets; the row and its email stay. Every user query must filter `deletedAt: null` (or treat a deleted user as not found). The `databaseHooks.session.create.before` hook in `server/src/lib/auth.ts` stops deleted users from signing in. Admins can't be deleted.
- Version 1: AI only suggests replies; auto-send (Phase 9) needs a team decision.
