// The full run: starts on the login page and goes through every feature of the app, one test
// case per feature, in order, in one browser tab (the admin stays signed in between them).
// Run with `bun run test:e2e:full`; the HTML report then opens with every test case, its steps,
// screenshots and trace. The servers and the test database are the same as for `test:e2e`.
import { randomUUID } from "node:crypto";
import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import {
  admin,
  expectHomePage,
  expectLoginPage,
  submitLogin,
  uniqueEmail,
} from "../e2e/helpers/auth";
import { createTicket } from "../e2e/helpers/inbound-email";
import { expect, test } from "../e2e/helpers/test";

// Each test builds on the one before, so stop at the first failure.
test.describe.configure({ mode: "serial" });

const run = Date.now();
const agent = {
  name: `Full Run Agent ${run}`,
  email: uniqueEmail("full-agent"),
  password: `Pw-${randomUUID()}`,
};
const subject = `Full run ${run}: cannot open my course`;
const otherSubject = `Full run ${run}: refund for my order`;
const replyText = `Thanks for writing, we are looking into it (${run}).`;

let context: BrowserContext;
let page: Page;
let request: APIRequestContext;
let ticketId: number;

test.beforeAll(async ({ browser, playwright, baseURL }) => {
  context = await browser.newContext({ baseURL });
  page = await context.newPage();
  request = await playwright.request.newContext({ baseURL });
});

test.afterAll(async () => {
  await context.close();
  await request.dispose();
});

function sidebar() {
  return page.getByRole("navigation");
}

async function openTicketsPage() {
  await sidebar().getByRole("link", { name: /^Tickets/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tickets" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Tickets" })).toHaveAttribute("aria-busy", "false");
}

function ticketRow(text: string) {
  return page.getByRole("table", { name: /tickets/i }).getByRole("row").filter({ hasText: text });
}

async function choose(combobox: string, option: string) {
  const select = page.getByRole("combobox", { name: combobox });
  await select.click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await expect(select).toContainText(option);
  await expect(select).toBeEnabled();
}

test("1. protected pages send a signed-out visitor to the login page", async () => {
  await page.goto("/tickets");
  await expectLoginPage(page);
});

test("2. a wrong password is refused", async () => {
  await submitLogin(page, { email: admin.email, password: "wrong-password" });
  await expect(page.getByRole("alert")).toContainText("Invalid email or password.");
  await expectLoginPage(page);
});

test("3. the admin signs in and sees the home page", async () => {
  await submitLogin(page, admin);
  await expectHomePage(page);
  await expect(page.getByRole("heading", { name: "Your queue" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Open tickets" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Total tickets" })).toBeVisible();
});

test("4. the admin creates an agent on the Users page", async () => {
  await sidebar().getByRole("link", { name: "Users" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Users" })).toBeVisible();

  await page.getByRole("button", { name: "New user" }).click();
  const dialog = page.getByRole("dialog", { name: "New user" });
  await dialog.getByLabel("Name").fill(agent.name);
  await dialog.getByLabel("Email").fill(agent.email);
  await dialog.getByLabel("Password").fill(agent.password);
  await dialog.getByRole("button", { name: "Create user" }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole("table", { name: "Users" }).getByRole("row").filter({
    hasText: agent.email,
  });
  await expect(row).toContainText(agent.name);
  await page.reload();
  await expect(row).toContainText(agent.name);
});

test("5. emails sent to the webhook become Open tickets in the list", async () => {
  const ticket = await createTicket(request, {
    subject,
    from: { email: uniqueEmail("student"), name: "Riya Sharma" },
    text: "Hi, when I click on my course I only see a blank page.",
  });
  ticketId = ticket.id;
  await createTicket(request, { subject: otherSubject, category: "RefundRequest" });

  await openTicketsPage();
  await expect(ticketRow(subject)).toContainText("Open");
  await expect(ticketRow(subject)).toContainText("Riya Sharma");
  await expect(ticketRow(otherSubject)).toContainText("Refund request");
});

test("6. the ticket list filters by subject and category", async () => {
  await page.getByRole("searchbox", { name: "Filter by subject" }).fill(`Full run ${run}`);
  await expect(page).toHaveURL(/subject=/);
  await expect(ticketRow(subject)).toBeVisible();
  await expect(ticketRow(otherSubject)).toBeVisible();

  await page.getByRole("combobox", { name: "Filter by category" }).click();
  await page.getByRole("option", { name: "Refund request" }).click();
  await expect(page).toHaveURL(/category=RefundRequest/);
  await expect(ticketRow(otherSubject)).toBeVisible();
  await expect(ticketRow(subject)).toHaveCount(0);

  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).toHaveURL("/tickets");
});

test("7. opening a ticket shows the email, and Back keeps the filters", async () => {
  await page.getByRole("searchbox", { name: "Filter by subject" }).fill(subject);
  // The box waits for a pause in typing before it filters.
  await expect(page).toHaveURL(/subject=/);
  await ticketRow(subject).getByRole("link", { name: subject }).click();

  await expect(page).toHaveURL(`/tickets/${ticketId}`);
  await expect(page.getByText("I only see a blank page.")).toBeVisible();

  await page.getByRole("link", { name: "Back to tickets" }).click();
  await expect(page.getByRole("searchbox", { name: "Filter by subject" })).toHaveValue(subject);
  await ticketRow(subject).getByRole("link", { name: subject }).click();
  await expect(page).toHaveURL(`/tickets/${ticketId}`);
});

test("8. category, assignee and status are saved and kept after a reload", async () => {
  await choose("Category", "Technical question");
  await choose("Assigned to", agent.name);
  await choose("Status", "Resolved");

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Category" })).toContainText("Technical question");
  await expect(page.getByRole("combobox", { name: "Assigned to" })).toContainText(agent.name);
  await expect(page.getByRole("combobox", { name: "Status" })).toContainText("Resolved");

  // Back to Open for the agent's part of the run.
  await choose("Status", "Open");
});

// The AI answers are faked in the browser so the run never uses the Groq quota; the AI
// services themselves are unit tested.
test("9. Summarize shows a summary of the ticket", async () => {
  await page.route(`**/api/tickets/${ticketId}/summary`, (route) =>
    route.fulfill({ json: { summary: "The student sees a blank course page." } }),
  );
  await page.getByRole("button", { name: "Summarize" }).click();
  await expect(page.getByRole("region", { name: "Summary" })).toContainText(
    "The student sees a blank course page.",
  );
});

test("10. Polish rewrites the draft reply in the reply box", async () => {
  const polished = "Hello Riya,\n\nWe are checking your course page.\n\nBest regards,\nAdmin";
  await page.route(`**/api/tickets/${ticketId}/replies/polish`, (route) =>
    route.fulfill({ json: { body: polished } }),
  );
  const box = page.getByRole("textbox", { name: "Your reply" });
  await box.fill("we check course page");
  await page.getByRole("button", { name: "Polish" }).click();
  await expect(box).toHaveValue(polished);
});

test("11. a reply is saved in the thread and kept after a reload", async () => {
  const box = page.getByRole("textbox", { name: "Your reply" });
  await box.fill(replyText);
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByRole("region", { name: "Replies (1)" })).toContainText(replyText);

  await page.reload();
  await expect(page.getByRole("region", { name: "Replies (1)" })).toContainText(replyText);
});

test("12. the light / dark switch is kept after a reload", async () => {
  const html = page.locator("html");
  const toDark = page.getByRole("button", { name: "Switch to dark mode" });
  if (await toDark.isVisible()) await toDark.click();
  await expect(html).toHaveClass(/dark/);
  await page.reload();
  await expect(html).toHaveClass(/dark/);

  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(html).not.toHaveClass(/dark/);
});

test("13. the admin signs out", async () => {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expectLoginPage(page);
  await page.goto("/");
  await expectLoginPage(page);
});

test("14. the agent signs in and finds the ticket in Your queue and My tickets", async () => {
  await submitLogin(page, agent);
  await expectHomePage(page, agent.name);
  await expect(page.getByRole("region", { name: "Your queue" })).toContainText(subject);

  await sidebar().getByRole("link", { name: /^My tickets/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My tickets" })).toBeVisible();
  await expect(ticketRow(subject)).toBeVisible();
  await expect(ticketRow(otherSubject)).toHaveCount(0);
});

test("15. the agent cannot open the admin-only Users page", async () => {
  await expect(sidebar().getByRole("link", { name: "Users" })).toHaveCount(0);
  await page.goto("/users");
  await expectHomePage(page, agent.name);
});

test("16. the agent resolves the ticket and it leaves Your queue", async () => {
  await sidebar().getByRole("link", { name: /^My tickets/ }).click();
  await ticketRow(subject).getByRole("link", { name: subject }).click();
  await expect(page.getByRole("region", { name: "Replies (1)" })).toContainText(replyText);
  await choose("Status", "Resolved");

  await sidebar().getByRole("link", { name: "Dashboard" }).click();
  await expectHomePage(page, agent.name);
  await expect(page.getByRole("region", { name: "Your queue" })).not.toContainText(subject);
});

test("17. the agent signs out", async () => {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expectLoginPage(page);
});
