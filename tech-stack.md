##Overview
One TypeScript project run with Bun: a React frontend and an Express API, with a PostgreSQL database, Claude for the AI features and an email service for receiving and sending email.


##Stack
| Part | Choice |
|---|---|
| Language | TypeScript |
| Runtime and package manager | Bun (workspaces: `client`, `server`) |
| Backend API | Express 5 |
| Frontend | React with Vite |
| UI | Tailwind CSS + shadcn/ui |
| Database | PostgreSQL |
| Database access | Prisma |
| Authentication | Better Auth (email + password, database sessions) |
| Receiving and sending email | Inbound email service: Postmark, SendGrid or Mailgun (to be chosen) |
| AI | Claude API through the official `@anthropic-ai/sdk` |
| Background jobs | pg-boss (job queue that runs on PostgreSQL) |
| Hosting | Railway, Render or a similar host that runs Bun, plus a hosted PostgreSQL (to be chosen) |


##Project Structure
```
client   React app (Vite, Tailwind)
server   Express API (Bun, Prisma)
```
In development, Vite sends `/api` requests to the Express server, so the browser sees one origin and the session cookie works without CORS setup.


##Authentication
- Library: Better Auth, using its Prisma adapter, mounted in Express at `/api/auth` before `express.json()`.
- Login method: email and password. Only admins and agents log in; students do not.
- Sessions: database sessions. Each session is a row in the `session` table, and the browser cookie holds only a session token.
  - Logging out, or an admin disabling a user, takes effect immediately because the session row is deleted.
  - An admin can see and revoke active sessions.
- Public sign-up is turned off (`emailAndPassword.disableSignUp`).
- Roles: `admin` and `agent`, managed with Better Auth's admin plugin.
- First admin: a seed script creates the admin account at deployment, using an email and password from environment variables.
- Agent accounts: created by the admin from the user management screen.

Why not Auth.js: its Credentials provider (email + password) only works with JWT sessions, not database sessions.


##Email Flow
1. A student emails the support address.
2. The email service sends the email to the app through a webhook.
3. The app saves a ticket with status Open and returns quickly.
4. A background job runs the AI step (see below).
5. Agent replies are sent back to the student through the same email service.


##AI
- Model: Claude Opus 5.5 (`claude-opus-5-5`) at low effort.
- One call per ticket that returns structured JSON:
  - `category`: one of General question, Technical question, Refund request
  - `summary`: a short summary for the agent
  - `suggested_reply`: a reply draft based on the knowledge base
- Structured outputs make sure the category is always one of the three allowed values.
- Prompt caching: the fixed instructions and knowledge base go first in the prompt and are cached, which lowers the cost of each ticket.
- Rough cost estimate: $0.02 to $0.05 per ticket (to be measured on real tickets).


##Knowledge Base
- Version 1: articles stored in a PostgreSQL table, with an admin screen to add and edit them.
- Relevant articles are found with PostgreSQL full-text search. If the knowledge base is small, all of it can go in the prompt.
- Later (if needed): semantic search with pgvector and an embeddings provider. Claude does not create embeddings, so this needs a separate service.


##Still To Decide
- Email service: Postmark, SendGrid or Mailgun.
- Hosting provider.
- Whether the AI sends replies on its own or only suggests them.
