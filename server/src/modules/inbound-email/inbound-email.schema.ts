import { z } from "zod";
import { TicketCategory } from "../../generated/prisma/enums";

// The email format the webhook accepts. It does not depend on an email service:
// when one is chosen, map its inbound webhook payload to this shape.
export const inboundEmailSchema = z
  .object({
    from: z.object({
      email: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email({ error: "Enter a valid email address." })),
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
    // The category the sender picked (e.g. on a support form). Leave it out when there is
    // none: the ticket stays Uncategorized until the AI sets it.
    category: z.enum(TicketCategory, { error: "Unknown category." }).optional(),
  })
  .refine((email) => !!email.text?.trim() || !!email.html?.trim(), {
    error: "The email needs a text or HTML body.",
    path: ["body"],
  });

export type InboundEmail = z.infer<typeof inboundEmailSchema>;
