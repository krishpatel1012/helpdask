import { Router } from "express";
import { AiUnavailableError } from "../../lib/ai";
import { invalidInput } from "../../lib/validation";
import { requireAdmin } from "../../middleware/require-admin";
import { requireAuth } from "../../middleware/require-auth";
import {
  createReplySchema,
  listDeletedTicketsQuerySchema,
  listTicketsQuerySchema,
  polishReplySchema,
  ticketIdParamsSchema,
  updateTicketSchema,
} from "./tickets.schema";
import {
  addReply,
  AssigneeNotFoundError,
  AssignmentLockedError,
  deleteTicket,
  getTicket,
  listAssignees,
  listDeletedTickets,
  listTickets,
  restoreTicket,
  TicketNotFoundError,
  updateTicket,
} from "./tickets.service";
import { polishReply } from "./polish-reply.service";
import { summarizeTicket } from "./summary.service";

// Mounted at /api/tickets. Admins and agents both handle tickets; only admins delete and
// restore them.
export const ticketsRouter = Router();

ticketsRouter.use(requireAuth);

// GET /api/tickets?subject=&sender=&category=&status=&resolvedBy=&assignedTo=&assignee=&sortBy=&sortOrder=&page=&pageSize=:
// one page of tickets, filtered and sorted by the database, plus the total number that match
// (first 20, newest first by default).
ticketsRouter.get("/", async (req, res) => {
  const parsed = listTicketsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json(invalidInput(parsed.error));
    return;
  }

  res.json(await listTickets(parsed.data, res.locals.user.id));
});

// GET /api/tickets/assignees: the admins and agents a ticket can be assigned to, by name.
// Before /:id, which would otherwise take "assignees" as a ticket id.
ticketsRouter.get("/assignees", async (_req, res) => {
  res.json({ assignees: await listAssignees() });
});

// GET /api/tickets/deleted?page=&pageSize=: the deleted tickets, the last deleted first. Admins
// only. Before /:id, like assignees.
ticketsRouter.get("/deleted", requireAdmin, async (req, res) => {
  const parsed = listDeletedTicketsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json(invalidInput(parsed.error));
    return;
  }

  res.json(await listDeletedTickets(parsed.data));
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
// PATCH /api/tickets/:id { status?, category?, assignedToId? }: changes the status, the
// category and / or who it is assigned to (null = unassign). Any admin or agent can change
// any ticket, but agents can't change the assignee of a Resolved or Closed one; an admin
// assigning it to someone reopens it.
ticketsRouter.patch("/:id", async (req, res) => {
  const params = ticketIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }
  const parsed = updateTicketSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(invalidInput(parsed.error));
    return;
  }

  try {
    res.json({ ticket: await updateTicket(params.data.id, parsed.data, res.locals.user) });
  } catch (error) {
    if (error instanceof TicketNotFoundError) {
      res.status(404).json({ error: error.message });
    } else if (error instanceof AssigneeNotFoundError || error instanceof AssignmentLockedError) {
      res.status(400).json({ error: "Invalid input", fields: { assignedToId: error.message } });
    } else {
      throw error;
    }
  }
});

// DELETE /api/tickets/:id: soft-deletes the ticket. Admins only.
ticketsRouter.delete("/:id", requireAdmin, async (req, res) => {
  const params = ticketIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }

  try {
    await deleteTicket(params.data.id);
    res.status(204).end();
  } catch (error) {
    if (error instanceof TicketNotFoundError) {
      res.status(404).json({ error: error.message });
      return;
    }
    throw error;
  }
});

// POST /api/tickets/:id/restore: undoes a delete. Admins only.
ticketsRouter.post("/:id/restore", requireAdmin, async (req, res) => {
  const params = ticketIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }

  try {
    await restoreTicket(params.data.id);
    res.status(204).end();
  } catch (error) {
    if (error instanceof TicketNotFoundError) {
      res.status(404).json({ error: error.message });
      return;
    }
    throw error;
  }
});

// POST /api/tickets/:id/replies { body }: adds a reply from the logged-in admin or agent and
// returns the ticket with its thread (201). The reply is saved only; emailing it comes with
// the email service.
ticketsRouter.post("/:id/replies", async (req, res) => {
  const params = ticketIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }
  const parsed = createReplySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(invalidInput(parsed.error));
    return;
  }

  try {
    const ticket = await addReply(params.data.id, res.locals.user.id, parsed.data);
    res.status(201).json({ ticket });
  } catch (error) {
    if (error instanceof TicketNotFoundError) {
      res.status(404).json({ error: error.message });
      return;
    }
    throw error;
  }
});

// POST /api/tickets/:id/replies/polish { body }: asks the AI (Groq) to improve the
// agent's draft and returns { body } with the polished text, signed with the agent's name. Nothing is saved: the agent
// reviews it in the reply box and sends it. 503 when the AI is not set up or fails.
ticketsRouter.post("/:id/replies/polish", async (req, res) => {
  const params = ticketIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }
  const parsed = polishReplySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(invalidInput(parsed.error));
    return;
  }

  try {
    res.json({ body: await polishReply(params.data.id, res.locals.user.name, parsed.data) });
  } catch (error) {
    if (error instanceof TicketNotFoundError) {
      res.status(404).json({ error: error.message });
    } else if (error instanceof AiUnavailableError) {
      // `code` is left out of the JSON when undefined.
      res.status(503).json({ error: error.message, code: error.code });
    } else {
      throw error;
    }
  }
});

// POST /api/tickets/:id/summary: asks the AI (Groq) for a short summary of the email and the
// reply thread and returns { summary }. Nothing is saved: every call writes a new summary from
// the ticket as it is now. 503 when the AI is not set up or fails.
ticketsRouter.post("/:id/summary", async (req, res) => {
  const params = ticketIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "Ticket not found." });
    return;
  }

  try {
    res.json({ summary: await summarizeTicket(params.data.id) });
  } catch (error) {
    if (error instanceof TicketNotFoundError) {
      res.status(404).json({ error: error.message });
    } else if (error instanceof AiUnavailableError) {
      // `code` is left out of the JSON when undefined.
      res.status(503).json({ error: error.message, code: error.code });
    } else {
      throw error;
    }
  }
});
