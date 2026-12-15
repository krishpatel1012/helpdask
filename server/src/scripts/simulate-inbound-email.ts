// Sends a test email to the local inbound email webhook, as an email service would.
// Needs the server running (bun run dev). Uses PORT and INBOUND_EMAIL_SECRET from .env.
// Run: bun run --filter server email:simulate -- --from student@example.com --subject "Help" --text "..." [--category RefundRequest]
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    from: { type: "string", default: "student@example.com" },
    name: { type: "string", default: "Test Student" },
    subject: { type: "string", default: "I can't log in to my course" },
    text: {
      type: "string",
      default: "Hi, since yesterday I get an error when I log in. Can you help?",
    },
    html: { type: "string" },
    // GeneralQuestion | TechnicalQuestion | RefundRequest; left out = Uncategorized.
    category: { type: "string" },
  },
});

const url = `http://localhost:${process.env.PORT ?? 3000}/api/webhooks/inbound-email`;
const email = {
  from: { email: values.from, name: values.name },
  subject: values.subject,
  text: values.html ? undefined : values.text,
  html: values.html,
  category: values.category,
};

const response = await fetch(url, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-webhook-secret": process.env.INBOUND_EMAIL_SECRET ?? "",
  },
  body: JSON.stringify(email),
});

console.log(`POST ${url} -> ${response.status}`);
console.log(JSON.stringify(await response.json(), null, 2));
if (!response.ok) process.exit(1);
