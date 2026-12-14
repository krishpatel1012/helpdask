import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { listTickets } from "./tickets.service";

// Mounted at /api/tickets. Admins and agents both handle tickets.
export const ticketsRouter = Router();

ticketsRouter.use(requireAuth);

// GET /api/tickets: all tickets, newest first.
ticketsRouter.get("/", async (_req, res) => {
  res.json({ tickets: await listTickets() });
});
