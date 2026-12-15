##Phase 5: Ticket List and Ticket Detail
Why now: after this phase the system works by hand, with no outside services. This gives a demo, a fallback when the AI fails, and a place to check AI results later.

- [x] Ticket list page as a table (newest first)
- [x] Filter by status and category
  - [x] Status filter (All statuses / Open / Resolved / Closed), done by the server, kept in the URL
  - [x] Category column and filter (All categories / each category), done by the server, kept in the URL
- [ ] Sort by created date and updated date
  - [x] Server-side sorting by every list column (#, subject, student, status, received), TanStack Table headers, sort kept in the URL
  - [ ] Updated date: add the column once tickets can be changed
- [x] Search by subject or student email (separate Subject and Sender filters; Sender matches name or email)
- [x] Pagination (server-side, 20 per page by default, 10 / 20 / 50 to choose, kept in the URL)
- [x] Ticket detail page: the email conversation, status and category (`/tickets/:id`, opened by clicking a subject; read-only, `GET /api/tickets/:id`)
- [x] Assign a ticket to an admin or agent ("Assigned to" select on the detail page, `PATCH /api/tickets/:id`; deleting a user unassigns their tickets)
- [ ] Change a ticket's status
- [x] ~~Change a ticket's category by hand~~ Dropped: the category is the one the sender chose (inbound email `category`), shown read-only on the detail page
- [ ] Empty states and loading states

Done when: an agent can find a ticket, open it and change its status.
