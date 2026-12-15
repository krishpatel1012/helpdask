##Phase 6: Receiving and Sending Email
Why after Phase 5: email is an outside service with accounts, webhooks and decisions still open. It is easier to plug it into a ticket system that already works. Can be built at the same time as Phase 7.

- [ ] Choose the email service (Postmark, SendGrid or Mailgun)
- [ ] Set up the support address and inbound webhook
- [x] Webhook API route: check that the request comes from the email service (shared secret; provider adapter still to add)
- [x] Create a ticket from each new email
- [ ] Add follow-up emails to the existing ticket (match by email headers or a ticket ID in the subject)
- [ ] Ignore auto-replies, such as out-of-office messages
- [ ] Reply box on the ticket detail page that sends the reply by email
  - [x] Reply thread and form on the detail page ("Send reply", `POST /api/tickets/:id/replies`)
  - [ ] Send it by email (needs the email service)
- [x] Save sent replies as messages on the ticket (`Reply` model)
- [ ] Test the full flow with a real email

Done when: an email sent to the support address appears as a ticket, and an agent reply reaches the student's inbox.
