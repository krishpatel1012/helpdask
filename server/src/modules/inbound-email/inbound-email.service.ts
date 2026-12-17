import { prisma } from "../../lib/db";
import { autoResolveEnabled } from "../../lib/knowledge-base";
import { TicketStatus } from "../../generated/prisma/enums";
import { ticketSelect } from "../tickets";
import type { InboundEmail } from "./inbound-email.schema";
import { emailBody } from "./html-to-text";

// Every email becomes a new ticket (no threading of follow-ups yet), in the category the sender
// picked, if any. It starts New when auto-resolve is on (the job then resolves it or opens it),
// otherwise Open.
export function createTicketFromEmail({ from, subject, text, html, category }: InboundEmail) {
  const body = emailBody({ text, html });
  return prisma.ticket.create({
    data: {
      subject,
      body,
      studentEmail: from.email,
      studentName: from.name || null,
      category: category ?? null,
      status: autoResolveEnabled() ? TicketStatus.New : TicketStatus.Open,
    },
    select: ticketSelect,
  });
}

// Hands a New ticket to the agents (Open), e.g. when its auto-resolve job could not be queued.
export function openNewTicket(id: number) {
  return prisma.ticket.updateMany({
    where: { id, status: TicketStatus.New },
    data: { status: TicketStatus.Open },
  });
}
