##Implementation Plan
Based on `project-scope.md` and `tech-stack.md`. Each phase ends with something that works and can be shown.

Assumption: in version 1 the AI only suggests replies, and an agent reviews and sends them. Auto-sending is in Phase 9 and needs a decision first.

How the order was chosen:
1. Foundation first: project, database and login are needed by everything else.
2. Dependencies: each phase uses something an earlier phase built.
3. Own parts before outside services: Phases 1 to 5 need only the database.
4. A working system before AI: the manual system is the demo, the fallback and the place to check AI results.
5. Risky parts last: auto-reply and deployment come at the end.


##Phases
Each phase has its own file in the `phases` folder, with its reason, task checklist and "Done when" line.

| # | Phase | Tasks | Depends on | Status |
|---|---|---|---|---|
| 1 | [Project Setup](phases/phase-01-project-setup.md) | 8 | None | In progress |
| 2 | [Authentication and Users](phases/phase-02-authentication-and-users.md) | 10 | 1 | In progress |
| 3 | [User Management (Admin Only)](phases/phase-03-user-management.md) | 6 | 2 | In progress |
| 4 | [Ticket Data Model](phases/phase-04-ticket-data-model.md) | 6 | 1 | In progress |
| 5 | [Ticket List and Ticket Detail](phases/phase-05-ticket-list-and-ticket-detail.md) | 10 | 2, 4 | In progress |
| 6 | [Receiving and Sending Email](phases/phase-06-receiving-and-sending-email.md) | 9 | 5, email service chosen | In progress |
| 7 | [Knowledge Base](phases/phase-07-knowledge-base.md) | 6 | 2 | Not started |
| 8 | [AI Features](phases/phase-08-ai-features.md) | 13 | 4, 7 | In progress |
| 9 | [Auto-Reply (optional)](phases/phase-09-auto-reply.md) | 5 | 8, team decision | In progress |
| 10 | [Dashboard](phases/phase-10-dashboard.md) | 11 | 5 | In progress |
| 11 | [Testing, Deployment and Handover](phases/phase-11-testing-deployment-and-handover.md) | 9 | All above, hosting chosen | In progress |

Total: 93 tasks.


##Milestones
| Milestone | After phase | What can be shown |
|---|---|---|
| Login works | 2 | The seeded admin logs in and out; protected pages are blocked |
| Manual ticket system | 5 | Agents find, open and update tickets (with sample data) |
| Real email | 6 | An email to the support address becomes a ticket; agent replies reach the student |
| AI assistance | 8 | New tickets get a category, a summary and a suggested reply |
| Live | 11 | The system runs in production and the team uses it |


##Order and Dependencies
- Phases 1 to 5 can be built without any outside service except the database.
- Phase 6 needs the email service to be chosen.
- Phases 6 and 7 can be built at the same time.
- Phase 8 needs Phases 4 and 7.
- Phase 9 is optional and needs a decision.
- Phase 10 can start any time after Phase 5.


##Decisions Needed (and When)
| Decision | Needed before |
|---|---|
| Email service: Postmark, SendGrid or Mailgun | Phase 6 |
| Who can edit knowledge base articles: admin only, or agents too | Phase 7 |
| Does the AI send replies on its own, and for which categories | Phase 9 |
| Hosting provider | Phase 11 |


##How to Use These Files
- Tick tasks (`- [x]`) in each phase file as you finish them.
- When a phase's "Done when" is true, set its status in the table above to "Done".
- Use "In progress" for the phase you are working on.
- If a task changes or a new one appears, edit the phase file and update the task count here.
