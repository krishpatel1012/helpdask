// Round trips for user management (create, update, delete) through the Users page and the
// real server: each change is saved and the user can (or can't) log in afterwards.
// The page and dialogs are unit tested; API error cases are in users.spec.ts.
import type { Browser, Page } from "@playwright/test";
import {
  admin,
  createUser,
  expectHomePage,
  expectLoginPage,
  signInByApi,
  submitLogin,
  uniqueEmail,
} from "./helpers/auth";
import { expect, test } from "./helpers/test";

const PASSWORD = "Secret-password-1";

function usersTable(page: Page) {
  return page.getByRole("table", { name: "Users" });
}

// The table row that contains `email`.
function userRow(page: Page, email: string) {
  return usersTable(page).getByRole("row").filter({ hasText: email });
}

async function openUsersPage(page: Page) {
  await page.goto("/users");
  await expect(page.getByRole("heading", { level: 1, name: "Users" })).toBeVisible();
  await expect(usersTable(page)).toHaveAttribute("aria-busy", "false");
}

// Logs in through the login form in a fresh browser, like the user would.
async function loginInNewBrowser(browser: Browser, credentials: { email: string; password: string }) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/login");
  await submitLogin(page, credentials);
  return { context, page };
}

test.describe("user management (admin)", () => {
  test.beforeEach(async ({ context, page }) => {
    await signInByApi(context.request, admin);
    await openUsersPage(page);
  });

  test("creates: a new agent appears in the table and can log in", async ({ page, browser }) => {
    const email = uniqueEmail("created");

    await page.getByRole("button", { name: "New user" }).click();
    const dialog = page.getByRole("dialog", { name: "New user" });
    await dialog.getByLabel("Name").fill("Created Agent");
    await dialog.getByLabel("Email").fill(email);
    await dialog.getByLabel("Password").fill(PASSWORD);
    await dialog.getByRole("button", { name: "Create user" }).click();

    await expect(dialog).toBeHidden();
    const row = userRow(page, email);
    await expect(row).toContainText("Created Agent");
    await expect(row).toContainText("Agent");
    await expect(row).toContainText("Active");

    const agent = await loginInNewBrowser(browser, { email, password: PASSWORD });
    await expectHomePage(agent.page, "Created Agent");
    await agent.context.close();
  });

  test("updates: name and email change, the password stays the same", async ({
    page,
    adminApi,
    browser,
  }) => {
    const agent = await createUser(adminApi, { password: PASSWORD });
    const newEmail = uniqueEmail("updated");
    await page.reload();

    await userRow(page, agent.email).getByRole("button", { name: `Edit ${agent.name}` }).click();
    const dialog = page.getByRole("dialog", { name: "Edit user" });
    await expect(dialog.getByLabel("Name")).toHaveValue(agent.name);
    await expect(dialog.getByLabel("Email")).toHaveValue(agent.email);
    await expect(dialog.getByLabel("New password")).toHaveValue("");
    await dialog.getByLabel("Name").fill("Updated Agent");
    await dialog.getByLabel("Email").fill(newEmail);
    await dialog.getByRole("button", { name: "Save changes" }).click();

    await expect(dialog).toBeHidden();
    await expect(userRow(page, newEmail)).toContainText("Updated Agent");
    await expect(usersTable(page)).not.toContainText(agent.email);

    // The password field was left empty, so the old password still works.
    const login = await loginInNewBrowser(browser, { email: newEmail, password: PASSWORD });
    await expectHomePage(login.page, "Updated Agent");
    await login.context.close();
  });

  test("updates: a new password replaces the old one", async ({ page, adminApi, browser }) => {
    const agent = await createUser(adminApi);
    const newPassword = "Brand-new-password-2";
    await page.reload();

    await userRow(page, agent.email).getByRole("button", { name: `Edit ${agent.name}` }).click();
    const dialog = page.getByRole("dialog", { name: "Edit user" });
    await dialog.getByLabel("New password").fill(newPassword);
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).toBeHidden();

    const login = await loginInNewBrowser(browser, { email: agent.email, password: newPassword });
    await expectHomePage(login.page, agent.name);
    await login.context.close();
  });

  test("deletes: a confirmed delete removes the agent, who can no longer log in", async ({
    page,
    adminApi,
    browser,
  }) => {
    const agent = await createUser(adminApi);
    await page.reload();
    await expect(userRow(page, agent.email)).toBeVisible();

    await userRow(page, agent.email).getByRole("button", { name: `Delete ${agent.name}` }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete user?" });
    await expect(dialog).toContainText(`${agent.name} (${agent.email})`);
    await dialog.getByRole("button", { name: "Delete" }).click();

    await expect(dialog).toBeHidden();
    await expect(usersTable(page)).not.toContainText(agent.email);
    // Still gone after a reload: the deletion was saved.
    await page.reload();
    await expect(usersTable(page)).toHaveAttribute("aria-busy", "false");
    await expect(usersTable(page)).not.toContainText(agent.email);

    const login = await loginInNewBrowser(browser, agent);
    await expect(login.page.getByRole("alert")).toContainText("Invalid email or password.");
    await expectLoginPage(login.page);
    await login.context.close();
  });
});
