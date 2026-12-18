import { z } from "zod";

// POST /api/notifications/:id/read. Same id rule as ticketIdParamsSchema (a PostgreSQL int).
export const notificationIdParamsSchema = z.object({
  id: z.coerce.number<string>().int().positive().max(2_147_483_647),
});
