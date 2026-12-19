##Phase 8: AI Features
Why here: the AI needs tickets to read (Phase 4) and articles to answer from (Phase 7). It is the hardest part to get right, so it comes after the system already works without it. Agents can still fix a wrong category by hand.

- [ ] Install `@anthropic-ai/sdk` and add the API key to environment variables
- [x] Set up pg-boss for background jobs (`server/src/lib/jobs.ts`)
- [x] Start an AI job when a ticket is created, so the webhook returns quickly (for now it only picks the category, with Groq's gpt-oss, when the sender gave none)
- [ ] Write the prompt: instructions, relevant articles, then the ticket
- [ ] One Claude call with structured output returning category, summary and suggested reply
- [ ] Turn on prompt caching for the fixed part of the prompt
- [ ] Save the results on the ticket
- [ ] Show the summary on the ticket detail page (on demand for now: the "Summarize" button writes a new, unsaved summary of the email and replies on every click; saving one per ticket comes with the AI job)
- [x] Third model (`qwen/qwen3.8-27b`) for Summarize and Polish when the first two are busy or at their limit
- [ ] Show the suggested reply in the reply box, so the agent can edit it and send it
- [ ] "Regenerate" button to run the AI again
- [ ] Handle errors: retry, and show the ticket without AI results if the AI fails
- [ ] Log token usage per ticket to track cost
- [ ] Test on 20 to 30 real or realistic emails and check the categories and replies

Done when: a new email automatically gets a category, a summary and a suggested reply.
