import { prisma } from "../../lib/db";
import { ticketSelect } from "../tickets";
import type { InboundEmail } from "./inbound-email.schema";

// Turns HTML into plain text: drops <style>/<script>, keeps line breaks, removes tags.
function htmlToText(html: string) {
  return html
    .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Every email becomes a new Open ticket (no threading of follow-ups yet), in the category the
// sender picked, if any.
export function createTicketFromEmail({ from, subject, text, html, category }: InboundEmail) {
  const body = text?.trim() ? text.trim() : htmlToText(html ?? "");
  return prisma.ticket.create({
    data: {
      subject,
      body,
      studentEmail: from.email,
      studentName: from.name || null,
      category: category ?? null,
    },
    select: ticketSelect,
  });
}
