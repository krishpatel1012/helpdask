##Phase 11: Testing, Deployment and Handover
Why last: deploy once everything works locally. Tests for each feature can also be written during earlier phases.

- [ ] Tests for login, roles and permissions
- [ ] Tests for the email webhook (new ticket, follow-up, auto-reply ignored)
- [ ] Tests for the AI step with the Claude call mocked
- [ ] Choose the hosting provider and create the production database (Railway chosen: `Dockerfile` + `railway.json` are ready, see README "Deploy to Railway"; the Railway project and Postgres are not created yet)
- [ ] Set the production environment variables
- [ ] Deploy, run migrations and run the admin seed script
- [ ] Point the real support email to the production webhook
- [ ] Basic error monitoring and logs
- [ ] Short user guide for admins and agents

Done when: the system runs in production and the team can use it.
