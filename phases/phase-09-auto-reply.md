##Phase 9: Auto-Reply (Needs a Decision First)
Why late and optional: it sends AI answers to students with no human check, which is the riskiest feature. It needs a team decision and evidence from Phase 8 that the suggested replies are good.

Do this phase only if the team decides the AI may send replies on its own.
- [x] Decide the rules: which categories may be answered automatically (for example, never refund requests) (the "Auto-resolve rules" in `server/Knowledge-Base.md`)
- [x] Have the AI report whether the knowledge base fully answers the question
- [x] Send automatically only when the rules pass; otherwise leave it for an agent (saved as a reply and the ticket Resolved; emailing it waits for the email service, Phase 6)
- [x] Mark auto-sent replies on the ticket
- [ ] Setting for the admin to turn auto-reply on and off (for now the `AUTO_RESOLVE` env var)

Done when: simple questions are answered automatically, and everything else waits for an agent.
