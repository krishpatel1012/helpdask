// POST /api/webhooks/inbound-email: each support email becomes a new Open ticket.
import { uniqueEmail } from "./helpers/auth";
import { SECRET, WEBHOOK, sampleEmail, sendEmail } from "./helpers/inbound-email";
import { expect, test } from "./helpers/test";

test.beforeAll(() => {
  expect(SECRET.length, "Set INBOUND_EMAIL_SECRET in server/.env.test").toBeGreaterThanOrEqual(16);
});

test.describe("authentication", () => {
  test("a request without the secret gets 401", async ({ request }) => {
    const response = await request.post(WEBHOOK, { data: sampleEmail() });

    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  test("a request with a wrong secret gets 401", async ({ request }) => {
    const response = await sendEmail(request, sampleEmail(), `${SECRET}-wrong`);

    expect(response.status()).toBe(401);
  });

  test("an admin session is not enough without the secret", async ({ adminApi }) => {
    const response = await adminApi.post(WEBHOOK, { data: sampleEmail() });

    expect(response.status()).toBe(401);
  });
});

test.describe("creating tickets", () => {
  test("an email becomes a new Open ticket", async ({ request }) => {
    const email = sampleEmail();
    const response = await sendEmail(request, email);

    expect(response.status()).toBe(201);
    const { ticket, ...rest } = await response.json();
    expect(rest).toEqual({});
    // Fails when a new field is exposed, so that it gets reviewed.
    expect(Object.keys(ticket).sort()).toEqual([
      "category",
      "createdAt",
      "id",
      "status",
      "studentEmail",
      "studentName",
      "subject",
    ]);
    expect(ticket).toMatchObject({
      id: expect.any(Number),
      subject: email.subject,
      studentEmail: email.from.email,
      studentName: "Test Student",
      status: "Open",
      // No category chosen by the sender: set later by the AI.
      category: null,
    });
  });

  test("the ticket gets the category the sender chose", async ({ request }) => {
    const response = await sendEmail(request, sampleEmail({ category: "RefundRequest" }));

    expect(response.status()).toBe(201);
    expect((await response.json()).ticket.category).toBe("RefundRequest");
  });

  test("each email gets its own ticket", async ({ request }) => {
    const email = sampleEmail();
    const first = await (await sendEmail(request, email)).json();
    const second = await (await sendEmail(request, email)).json();

    expect(second.ticket.id).not.toBe(first.ticket.id);
  });

  test("the sender's email is trimmed and lower-cased", async ({ request }) => {
    const address = uniqueEmail("mixed");
    const response = await sendEmail(
      request,
      sampleEmail({ from: { email: `  ${address.toUpperCase()} ` } }),
    );

    expect(response.status()).toBe(201);
    expect((await response.json()).ticket).toMatchObject({
      studentEmail: address,
      studentName: null,
    });
  });

  test("an email without a subject gets '(no subject)'", async ({ request }) => {
    const withoutSubject = sampleEmail();
    delete (withoutSubject as { subject?: string }).subject;

    const missing = await sendEmail(request, withoutSubject);
    const empty = await sendEmail(request, sampleEmail({ subject: "   " }));

    expect((await missing.json()).ticket.subject).toBe("(no subject)");
    expect((await empty.json()).ticket.subject).toBe("(no subject)");
  });

  test("an HTML-only email is accepted", async ({ request }) => {
    const response = await sendEmail(
      request,
      sampleEmail({ text: undefined, html: "<p>Refund <b>please</b></p>" }),
    );

    expect(response.status()).toBe(201);
  });
});

test.describe("invalid emails", () => {
  test("a bad sender address and a missing body get 400 with messages", async ({ request }) => {
    const response = await sendEmail(request, {
      from: { email: "not-an-email" },
      subject: "Hello",
    });

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid input",
      fields: {
        "from.email": "Enter a valid email address.",
        body: "The email needs a text or HTML body.",
      },
    });
  });

  test("a body of only spaces counts as missing", async ({ request }) => {
    const response = await sendEmail(request, sampleEmail({ text: "   ", html: "" }));

    expect(response.status()).toBe(400);
    expect((await response.json()).fields).toEqual({
      body: "The email needs a text or HTML body.",
    });
  });

  test("an unknown category gets 400", async ({ request }) => {
    const response = await sendEmail(request, sampleEmail({ category: "Spam" }));

    expect(response.status()).toBe(400);
    expect((await response.json()).fields).toEqual({ category: "Unknown category." });
  });

  test("an email without a sender gets 400", async ({ request }) => {
    const response = await sendEmail(request, { subject: "Hi", text: "Hello" });

    expect(response.status()).toBe(400);
    expect((await response.json()).fields).toHaveProperty("from");
  });
});

test.describe("authentication order", () => {
  test("the secret is checked before the body is read", async ({ request }) => {
    const response = await request.post(WEBHOOK, {
      headers: { "x-webhook-secret": "wrong", "content-type": "application/json" },
      data: "{not json",
    });

    expect(response.status()).toBe(401);
  });

  test("the secret must match exactly", async ({ request }) => {
    // (Not leading/trailing spaces: HTTP itself trims them from header values.)
    for (const secret of [SECRET.toUpperCase(), SECRET.slice(0, -1), `${SECRET}x`, ""]) {
      const response = await sendEmail(request, sampleEmail(), secret);
      expect(response.status(), `secret "${secret}"`).toBe(401);
    }
  });
});

test.describe("request format", () => {
  test("broken JSON gets 400", async ({ request }) => {
    const response = await request.post(WEBHOOK, {
      headers: { "x-webhook-secret": SECRET, "content-type": "application/json" },
      data: '{"from": {"email": ',
    });

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid JSON" });
  });

  test("a body that is not JSON gets 415", async ({ request }) => {
    const response = await request.post(WEBHOOK, {
      headers: { "x-webhook-secret": SECRET },
      form: { from: "student@example.com", text: "Hello" },
    });

    expect(response.status()).toBe(415);
    expect(await response.json()).toEqual({ error: "Content-Type must be application/json" });
  });

  test("an email up to 2 MB is accepted", async ({ request }) => {
    const response = await sendEmail(request, sampleEmail({ text: "x".repeat(1_500_000) }));

    expect(response.status()).toBe(201);
  });

  test("an email over 2 MB gets 413", async ({ request }) => {
    const response = await sendEmail(request, sampleEmail({ text: "x".repeat(2_200_000) }));

    expect(response.status()).toBe(413);
    expect(await response.json()).toEqual({ error: "Request body too large" });
  });

  test("only POST is allowed", async ({ request }) => {
    const headers = { "x-webhook-secret": SECRET };

    expect((await request.get(WEBHOOK, { headers })).status()).toBe(404);
    expect((await request.put(WEBHOOK, { headers, data: sampleEmail() })).status()).toBe(404);
  });

  test("extra fields from the email service are ignored", async ({ request }) => {
    const response = await sendEmail(
      request,
      sampleEmail({ to: ["support@example.com"], headers: { "X-Mailer": "Test" }, id: 999 }),
    );

    expect(response.status()).toBe(201);
    const { ticket } = await response.json();
    expect(ticket.id).not.toBe(999);
    expect(Object.keys(ticket)).not.toContain("to");
  });
});

test.describe("ticket fields", () => {
  test("ticket ids go up with each email", async ({ request }) => {
    const first = (await (await sendEmail(request, sampleEmail())).json()).ticket.id;
    const second = (await (await sendEmail(request, sampleEmail())).json()).ticket.id;

    expect(second).toBeGreaterThan(first);
  });

  test("the creation time is now", async ({ request }) => {
    const before = Date.now();
    const { ticket } = await (await sendEmail(request, sampleEmail())).json();

    const createdAt = new Date(ticket.createdAt).getTime();
    expect(createdAt).toBeGreaterThanOrEqual(before - 5_000);
    expect(createdAt).toBeLessThanOrEqual(Date.now() + 5_000);
  });

  test("subject and name keep non-English characters", async ({ request }) => {
    const response = await sendEmail(
      request,
      sampleEmail({ subject: "Rückerstattung bitte 🙏 — कृपया मदद करें", from: { email: uniqueEmail(), name: "Zoë Ñúñez" } }),
    );

    expect((await response.json()).ticket).toMatchObject({
      subject: "Rückerstattung bitte 🙏 — कृपया मदद करें",
      studentName: "Zoë Ñúñez",
    });
  });

  test("spaces around the subject and name are removed", async ({ request }) => {
    const response = await sendEmail(
      request,
      sampleEmail({ subject: "  Help  ", from: { email: uniqueEmail(), name: "  Ana  " } }),
    );

    expect((await response.json()).ticket).toMatchObject({ subject: "Help", studentName: "Ana" });
  });

  test("an empty sender name is stored as no name", async ({ request }) => {
    const response = await sendEmail(
      request,
      sampleEmail({ from: { email: uniqueEmail(), name: "   " } }),
    );

    expect((await response.json()).ticket.studentName).toBeNull();
  });

  test("a subject over 500 or a name over 200 characters gets 400", async ({ request }) => {
    const response = await sendEmail(
      request,
      sampleEmail({ subject: "s".repeat(501), from: { email: uniqueEmail(), name: "n".repeat(201) } }),
    );

    expect(response.status()).toBe(400);
    expect(Object.keys((await response.json()).fields).sort()).toEqual(["from.name", "subject"]);
  });
});
