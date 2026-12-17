import { timingSafeEqual } from "node:crypto";
import express, { type RequestHandler, Router } from "express";
import { queueTicketAutoResolve, queueTicketClassification } from "../../lib/jobs";
import { TicketStatus } from "../../generated/prisma/enums";
import { inboundEmailSchema } from "./inbound-email.schema";
import { createTicketFromEmail, openNewTicket } from "./inbound-email.service";

// Shared secret the email service sends in the x-webhook-secret header.
const secret = process.env.INBOUND_EMAIL_SECRET ?? "";
if (secret.length < 16) {
  throw new Error(
    "INBOUND_EMAIL_SECRET is not set or too short (16+ characters; e.g. openssl rand -hex 32)",
  );
}
const secretBytes = Buffer.from(secret);

// Rejects requests without the right secret. Compared in constant time.
const requireWebhookSecret: RequestHandler = (req, res, next) => {
  const given = Buffer.from(req.get("x-webhook-secret") ?? "");
  if (given.length !== secretBytes.length || !timingSafeEqual(given, secretBytes)) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
};

// Mounted at /api/webhooks/inbound-email, before the app's express.json():
// it parses JSON itself with a bigger limit, because emails can be large.
export const inboundEmailRouter = Router();

// Only JSON bodies: anything else would reach the handler with no body at all.
const requireJson: RequestHandler = (req, res, next) => {
  if (req.method === "POST" && !req.is("application/json")) {
    res.status(415).json({ error: "Content-Type must be application/json" });
    return;
  }
  next();
};

inboundEmailRouter.use(requireWebhookSecret, requireJson, express.json({ limit: "2mb" }));

// POST /api/webhooks/inbound-email: one email in, one new ticket out.
inboundEmailRouter.post("/", async (req, res) => {
  const parsed = inboundEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    const fields = Object.fromEntries(
      parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]),
    );
    res.status(400).json({ error: "Invalid input", fields });
    return;
  }

  const ticket = await createTicketFromEmail(parsed.data);

  // Auto-resolve is on: the AI tries to answer it from the knowledge base in the background
  // (and classifies it first when it has no category, so a refund request is never answered
  // automatically). If that can't be queued, the ticket goes straight to the agents, so it is
  // never left New (hidden from the list).
  let classifyLater = !ticket.category;
  if (ticket.status === TicketStatus.New) {
    try {
      await queueTicketAutoResolve(ticket.id);
      classifyLater = false;
    } catch (error) {
      console.error(`Queuing the auto-resolve of ticket ${ticket.id} failed:`, error);
      await openNewTicket(ticket.id);
      ticket.status = TicketStatus.Open;
    }
  }

  // No category from the sender and no auto-resolve: the AI picks one in the background, so the
  // email service gets its answer at once. If queuing fails the ticket is still saved (a 500
  // would make the service send the email again and create a duplicate); it stays Uncategorized.
  if (classifyLater) {
    await queueTicketClassification(ticket.id).catch((error: unknown) =>
      console.error(`Queuing the classification of ticket ${ticket.id} failed:`, error),
    );
  }

  res.status(201).json({ ticket });
});
