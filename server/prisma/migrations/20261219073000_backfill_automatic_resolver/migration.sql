-- "Resolved automatically" now goes by resolvedById instead of the assignee. Tickets resolved
-- automatically before that column existed are the finished ones still assigned to the AI agent
-- with an automatic reply: without this they would drop out of the number. Who resolved the other
-- old tickets was never saved, so they stay null.
UPDATE "ticket" t SET "resolvedById" = t."assignedToId"
WHERE t."assignedToId" = 'ai-agent'
  AND t."status" IN ('Resolved', 'Closed')
  AND t."resolvedById" IS NULL
  AND EXISTS (SELECT 1 FROM "reply" r WHERE r."ticketId" = t."id" AND r."fromAi");
