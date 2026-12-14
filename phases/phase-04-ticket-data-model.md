##Phase 4: Ticket Data Model
Why now: tickets are the center of the system. The ticket list, email, AI and dashboard all read or write these tables.

- [ ] `Ticket` table: id, subject, body, student email, student name, status, category, summary, suggested reply, created and updated dates (done except category, summary and suggested reply)
- [x] `status` enum: Open, Resolved, Closed
- [ ] `category` enum: General question, Technical question, Refund request (can be empty until the AI runs)
- [ ] `Message` table: each email in and reply out, linked to a ticket
- [ ] Database indexes for status, category and created date
- [ ] Seed script with sample tickets for development

Done when: sample tickets are in the database.
