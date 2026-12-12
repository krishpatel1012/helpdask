##Phase 2: Authentication and Users
Why now: almost every page and API route depends on knowing who the user is and what role they have. Adding login later would mean changing every page again.

- [x] Install Better Auth with the Prisma adapter
- [x] Turn on email and password login with database sessions
- [ ] Turn off public sign-up
- [ ] Add the admin plugin with `admin` and `agent` roles
- [x] Run the migration for the auth tables (user, session, account)
- [ ] Write a seed script that creates the first admin from environment variables
- [ ] Build the login page
- [ ] Add logout
- [ ] Protect all pages and API routes: logged-out users go to the login page
- [ ] Add a role check helper for admin-only pages

Done when: the seeded admin can log in and log out, and protected pages are blocked when logged out.
