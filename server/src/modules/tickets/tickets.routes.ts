import { Router } from "express";
import { invalidInput } from "../../lib/validation";
import { requireAuth } from "../../middleware/require-auth";
import { listTicketsQuerySchema, ticketIdParamsSchema } from "./tickets.schema";
import { getTicket, listTickets, TicketNotFoundError } from "./tickets.service";

// Mounted at /api/tickets. Admins and agents both handle tickets.
export const ticketsRouter = Router();

ticketsRouter.use(requireAuth);

// GET /api/tickets?subject=&sender=&category=&status=&sortBy=&sortOrder=&page=&pageSize=:
// one page of tickets, filtered and sorted by the database, plus the total number that match
// (first 20, newest first by default).
ticketsRouter.get("/", async (req, res) => {
  const parsed = listTicketsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json(invalidInput(parsed.error));
    return;
  }

  res.json(await listTickets(parsed.data));
});

// GET /api/tickets/:id: one ticket with its email text.
ticketsRouter.get("/:id", async (req, res) => {
  const params = ticketIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }

  try {
    res.json({ ticket: await getTicket(params.data.id) });
  } catch (error) {
    if (error instanceof TicketNotFoundError) {
      res.status(404).json({ error: error.message });
      return;
    }
    throw error;
  }
});