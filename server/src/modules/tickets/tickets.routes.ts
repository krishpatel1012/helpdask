import { Router } from "express";
import { invalidInput } from "../../lib/validation";
import { requireAuth } from "../../middleware/require-auth";
import { listTicketsQuerySchema } from "./tickets.schema";
import { listTickets } from "./tickets.service";

// Mounted at /api/tickets. Admins and agents both handle tickets.
export const ticketsRouter = Router();

ticketsRouter.use(requireAuth);

// GET /api/tickets?sortBy=&sortOrder=: all tickets, sorted by the database (newest first by default).
ticketsRouter.get("/", async (req, res) => {
  const parsed = listTicketsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json(invalidInput(parsed.error));
    return;
  }

  res.json({ tickets: await listTickets(parsed.data) });
});
