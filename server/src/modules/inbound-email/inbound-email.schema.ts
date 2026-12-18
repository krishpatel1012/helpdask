import { z } from "zod";
import { TicketCategory } from "../../generated/prisma/enums";
import { emailBody } from "./html-to-text";

// The email format the webhook accepts. It does not depend on an email service:
// when one is chosen, map its inbound webhook payload to this shape.
export const inboundEmailSchema = z
  .object({
    from: z.object({
      email: z
        .string()
        .trim()
        .toLowerCase()
        // 254 characters is the longest address mail can be delivered to (RFC 5321).
        .pipe(z.email({ error: "Enter a valid email address." }).max(254, {
          error: "Enter a valid email address.",
        })),
      name: z.string().trim().max(200).optional(),
    }),
    subject: z
      .string()
      .trim()
      .max(500)
      .optional()
      .transform((subject) => subject || "(no subject)"),
    text: z.string().optional(),
    html: z.string().optional(),
    // The category the sender picked (e.g. on a support form). Leave it out or send null when
    // there is none: the ticket stays Uncategorized until the AI sets it.
    category: z.enum(TicketCategory, { error: "Unknown category." }).nullish(),
  })
  // The text of the HTML counts, not its tags: "<p><img src=x></p>" would make an empty ticket.
  .refine((email) => emailBody(email) !== "", {
    error: "The email needs a text or HTML body.",
    path: ["body"],
  });

export type InboundEmail = z.infer<typeof inboundEmailSchema>;
