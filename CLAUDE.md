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
- UI: shadcn/ui (Base UI, default `nova` style, neutral theme) in `client/src/components/ui`. Use these components and theme tokens (`bg-background`, `text-muted-foreground`) rather than raw colors. Add more from `client/` with `bunx --bun shadcn@latest add <name>`. `@/` maps to `client/src`.
- Forms: react-hook-form + Zod (`zodResolver`) with shadcn `Field` / `FieldLabel` / `Input` / `FieldError`; request-level errors go in a destructive `Alert`. Copy the pattern in `client/src/pages/LoginPage.tsx`.
- AI: Claude API via `@anthropic-ai/sdk`. Background jobs: pg-boss.

## Commands (run from the project root)
- `bun run dev`: start client (http://localhost:5180) and server (http://localhost:3000)
- `bun run typecheck` / `bun run build`
- `bun run --filter server db:generate | db:migrate | db:studio | db:seed` (seed creates the admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`)

## Project-specific gotchas
- Node on this machine is 20.18, too old for Vite and Prisma 7. Run them with Bun: scripts use `bun --bun vite` and `bun --bun prisma`. Keep it that way.
- The Prisma CLI is pinned to `7.10.1` to match `@prisma/client`; `bun add prisma` resolves an 8.x release candidate. Install with `--ignore-scripts` (its preinstall check needs Node 20.19+).
- Prisma 7: the DB URL lives in `server/prisma.config.ts` (uses `DATABASE_URL_UNPOOLED`), not in `schema.prisma`. The app uses `DATABASE_URL` through `@prisma/adapter-pg`. The generated client goes in `server/src/generated/prisma` (git-ignored).
- The client uses a fixed port 5180 with `strictPort` (5173–5175 are used by other local apps). Vite proxies `/api` to the server, so there's no CORS setup.
- shadcn components import `cn` from the `cn` npm package (shadcn's official replacement for `clsx` + `tailwind-merge`); don't add those two.
- The `@/` alias is set in both `client/tsconfig.json` and `client/vite.config.ts`; keep them in sync. No `baseUrl`.
- Chrome's autofill background is `!important`; the `input:autofill` rule in `client/src/index.css` hides it for all inputs.
- Express 5 forwards errors from async handlers to the error middleware automatically.

## Decisions so far
- Ticket statuses: Open, Resolved, Closed. Categories: General question, Technical question, Refund request.
- The system is deployed with one admin (seed script); the admin creates agents. Students don't log in.
- Version 1: AI only suggests replies; auto-send (Phase 9) needs a team decision.
