##Phase 10: Dashboard
Why late: it only shows numbers about tickets, so it is useful only once real tickets exist. Can start any time after Phase 5.

- [x] Total tickets and open tickets (on the home page, `GET /api/dashboard`)
- [x] Tickets resolved by the AI agent, and their share of all tickets
- [x] Average resolution time (arrival to first Resolved / Closed, `Ticket.resolvedAt`)
- [ ] Ticket counts by status
- [ ] Ticket counts by category
- [x] Tickets per day (chart): new tickets on each of the last 30 days, in the viewer's time zone
- [x] Ticket list filter by assignee (`?assignee=<user id>` or `none`)
- [x] Team workload numbers for admins: open and resolved this week per agent, and unassigned (`GET /api/dashboard/workload`)
- [x] Team workload panel on the home page (admins only), linking to each agent's tickets
- [ ] Average time to first reply
- [ ] Links from each number to the filtered ticket list

Done when: the dashboard shows real numbers from the database.
