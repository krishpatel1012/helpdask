##Phase 7: Knowledge Base
Why before AI: the AI writes replies from the knowledge base. Without articles, the suggested replies have nothing to be based on. Can be built at the same time as Phase 6.

- [ ] `Article` table: title, content, updated date
- [ ] Knowledge base page: list, create, edit and delete articles
- [ ] Decide who can edit articles (admin only, or agents too)
- [ ] Add PostgreSQL full-text search over articles
- [ ] Function that returns the most relevant articles for a ticket
- [ ] Add the real support articles (or sample ones)

Done when: searching with a ticket's text returns relevant articles.
