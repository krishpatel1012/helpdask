##Problem
The team gets hundreds of support emails a day. Agents read, classify and answer each one by hand, which is slow and leads to impersonal, canned replies.

##Solution
Build a ticket management system that uses AI to classify, answer and route support tickets automatically. Students get faster, more personal replies, and agents have more time for complex issues.


##Features
Receive support emails and create tickets from them
Write human-friendly replies automatically using a knowledge base
Ticket list with filtering and sorting
Ticket detail view
AI ticket classification
AI summaries
AI-suggested replies
User management (admin only)
Dashboard to view and manage all tickets


##Users and Roles
Admin
- The system is deployed with one admin account already created.
- The admin creates additional agent accounts.
- The admin can do everything an agent can do.

Agent
- Created by the admin.
- Views, manages and answers tickets.

Student
- Sends support emails. Does not log in to the system.


##Ticket Statuses
Each ticket has exactly one status:
- Open: the ticket is new or still needs work.
- Resolved: the issue has been answered or fixed.
- Closed: the ticket is finished and no more work is expected.


##Ticket Categories
Each ticket belongs to exactly one category:
- General question
- Technical question
- Refund request

The AI assigns the category when the ticket is created.


##Open Questions
- AI replies: does the AI send replies on its own, or only suggest them for an agent to approve?
- Routing: route tickets to whom (agent, team, or not in version 1)?
- Status changes: who moves a ticket between statuses, and does a student reply reopen a Resolved or Closed ticket?
- Categories: can an agent change a category the AI got wrong?
- Assignment: can a ticket be assigned to a specific agent? Decided (2026-12-15): yes. Any admin or agent can assign a ticket to any admin or agent, or unassign it, from the ticket detail page. Decided (2026-12-19): when an admin assigns a Resolved or Closed ticket to someone, it reopens. Agents have to reopen it first, and nobody can unassign it while it is finished.
- Knowledge base: does it exist, what format, and who updates it?
- Email: which provider, do agent replies go back to the student by email, and are follow-up emails added to the same ticket?
- Admin setup: how are the first admin's login details set when the system is deployed?
- Success metrics, deadline, tech stack and AI provider.
