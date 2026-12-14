import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import type { APIRequestContext } from "@playwright/test";
import { uniqueEmail } from "./auth";

export const WEBHOOK = "/api/webhooks/inbound-email";
export const SECRET =
  parseEnv(readFileSync("server/.env.test", "utf8")).INBOUND_EMAIL_SECRET ?? "";

// Sends `email` to the inbound email webhook the way the email service would.
export function sendEmail(request: APIRequestContext, email: object, secret = SECRET) {
  return request.post(WEBHOOK, { data: email, headers: { "x-webhook-secret": secret } });
}

// A valid email from a new student; `changes` replaces any field.
export function sampleEmail(changes: object = {}) {
  return {
    from: { email: uniqueEmail("student"), name: "Test Student" },
    subject: "I can't log in to my course",
    text: "Hi, since yesterday I get an error when I log in.",
    ...changes,
  };
}

// Sends an email and returns the ticket it created. Fails the test if none was created.
export async function createTicket(request: APIRequestContext, changes: object = {}) {
  const response = await sendEmail(request, sampleEmail(changes));
  if (response.status() !== 201) {
    throw new Error(`Webhook answered ${response.status()}: ${await response.text()}`);
  }
  return (await response.json()).ticket as {
    id: number;
    subject: string;
    studentEmail: string;
    studentName: string | null;
    status: string;
    category: string | null;
    createdAt: string;
  };
}
