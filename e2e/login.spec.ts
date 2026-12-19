import type { Page } from "@playwright/test";
import {
  admin,
  authPost,
  createUser,
  expectHomePage,
  expectLoginPage,
  INVALID_CREDENTIALS,
  loginForm,
  submitLogin,
  uniqueEmail,
} from "./helpers/auth";
import { expect, test } from "./helpers/test";

const SIGN_IN_URL = "**/api/auth/sign-in/email";

// Counts the sign-in requests the page sends.
function countSignIns(page: Page) {
  const counter = { count: 0 };
  page.on("request", (request) => {
    if (request.url().endsWith("/api/auth/sign-in/email")) counter.count++;
  });
  return counter;
}

// Holds sign-in requests until release() is called, so the pending state can be checked.
async function holdSignIn(page: Page) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(SIGN_IN_URL, async (route) => {
    await released;
    await route.continue();
  });
  return release;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
});

test.describe("successful login", () => {
  test("admin lands on the home page with the Tickets and Users links", async ({ page }) => {
    await submitLogin(page, admin);

    await expectHomePage(page);
    // In the sidebar: the dashboard also has links whose names contain "tickets".
    const sidebar = page.getByRole("navigation");
    await expect(sidebar.getByRole("link", { name: /^Tickets/ })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: "Users" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  });

  test("agent lands on the home page without the Users link", async ({ page, agent }) => {
    await submitLogin(page, agent);

    await expectHomePage(page, agent.name);
    await expect(page.getByRole("navigation")).toContainText(agent.name);
    await expect(page.getByRole("link", { name: "Users" })).toBeHidden();
  });

  test("pressing Enter in the password field submits the form", async ({ page, agent }) => {
    const form = loginForm(page);
    await form.email.fill(agent.email);
    await form.password.fill(agent.password);
    await form.password.press("Enter");

    await expectHomePage(page, agent.name);
  });

  test("email ignores case and surrounding spaces", async ({ page, agent }) => {
    await submitLogin(page, { ...agent, email: `  ${agent.email.toUpperCase()}  ` });

    await expectHomePage(page, agent.name);
  });

  test("non-ASCII password at the 128-character limit works", async ({ page, adminApi }) => {
    const user = await createUser(adminApi, { password: "pässwörd-密码-".padEnd(128, "ж") });
    await submitLogin(page, user);

    await expectHomePage(page, user.name);
  });

  test("a second submit while signing in is ignored", async ({ page, agent }) => {
    const signIns = countSignIns(page);
    const release = await holdSignIn(page);
    await submitLogin(page, agent);

    await expect(page.getByRole("button", { name: "Signing in..." })).toBeDisabled();
    await loginForm(page).password.press("Enter");
    release();

    await expectHomePage(page, agent.name);
    expect(signIns.count).toBe(1);
  });

  // The app does not remember the requested page: login always ends on the home page.
  test("lands on the home page after being sent to login from another page", async ({ page }) => {
    await page.goto("/users");
    await expectLoginPage(page);
    await submitLogin(page, admin);

    await expectHomePage(page);
  });

  test("a name containing HTML is shown as plain text", async ({ page, adminApi }) => {
    const user = await createUser(adminApi, { name: "<img src=x alt=injected> Bob" });
    await submitLogin(page, user);

    await expectHomePage(page, user.name);
    await expect(page.getByRole("img", { name: "injected" })).toHaveCount(0);
  });
});

test.describe("form validation", () => {
  test("empty fields show errors and send no request", async ({ page }) => {
    const signIns = countSignIns(page);
    const form = loginForm(page);
    await form.submit.click();

    await expect(form.email).toHaveAccessibleDescription("Email is required.");
    await expect(form.password).toHaveAccessibleDescription("Password is required.");
    await expect(form.email).toBeFocused();
    expect(signIns.count).toBe(0);
  });

  const malformedEmails = [
    "plainaddress",
    "user@",
    "@example.com",
    "user@example",
    "a b@example.com",
  ];
  for (const email of malformedEmails) {
    test(`malformed email "${email}" is rejected without a request`, async ({ page }) => {
      const signIns = countSignIns(page);
      await submitLogin(page, { email, password: "some-password" });

      await expect(loginForm(page).email).toHaveAccessibleDescription(
        "Enter a valid email address.",
      );
      expect(signIns.count).toBe(0);
    });
  }

  test("email error appears on submit, not on blur, and clears once the email is valid", async ({ page }) => {
    const { email, submit } = loginForm(page);
    await email.fill("user@");
    await expect(page.getByText("Enter a valid email address.")).toBeHidden();
    await email.blur();
    await expect(page.getByText("Enter a valid email address.")).toBeHidden();
    await submit.click();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();

    await email.fill("user@example.com");
    await expect(page.getByText("Enter a valid email address.")).toBeHidden();
  });
});

test.describe("rejected login", () => {
  test("wrong password and unknown email give the same answer", async ({ page, agent }) => {
    const attempt = async (email: string) => {
      const responsePromise = page.waitForResponse(SIGN_IN_URL);
      await submitLogin(page, { email, password: "wrong-password" });
      const response = await responsePromise;
      await expect(loginForm(page).error).toHaveText(INVALID_CREDENTIALS);
      await expectLoginPage(page);
      return { status: response.status(), body: await response.json() };
    };

    const wrongPassword = await attempt(agent.email);
    await page.reload();
    const unknownEmail = await attempt(uniqueEmail("unknown"));

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail).toEqual(wrongPassword);
  });

  test("password must match exactly, including case and spaces", async ({ page, agent }) => {
    const { error } = loginForm(page);
    for (const password of [agent.password.toUpperCase(), `${agent.password} `]) {
      await submitLogin(page, { ...agent, password });
      await expect(error).toHaveText(INVALID_CREDENTIALS);
      await page.reload();
      await expect(error).toBeHidden();
    }
  });

  test("error disappears while retrying, and the retry can succeed", async ({ page, agent }) => {
    const { error } = loginForm(page);
    await submitLogin(page, { ...agent, password: "wrong-password" });
    await expect(error).toHaveText(INVALID_CREDENTIALS);

    const release = await holdSignIn(page);
    await submitLogin(page, agent);
    await expect(page.getByRole("button", { name: "Signing in..." })).toBeVisible();
    await expect(error).toBeHidden();
    release();

    await expectHomePage(page, agent.name);
  });

  test("SQL injection in the email or password does not log in", async ({ page }) => {
    const { error } = loginForm(page);
    await submitLogin(page, { email: admin.email, password: "' OR '1'='1' --" });
    await expect(error).toHaveText(INVALID_CREDENTIALS);

    await page.reload();
    await submitLogin(page, { email: "x'or'1@example.com", password: admin.password });
    await expect(error).toHaveText(INVALID_CREDENTIALS);
    await expectLoginPage(page);
  });

  test("very long password and email are rejected with a message", async ({ page, agent }) => {
    const { error, submit } = loginForm(page);
    await submitLogin(page, { ...agent, password: "a".repeat(10_000) });
    await expect(error).toHaveText("Password too long");

    await page.reload();
    await submitLogin(page, { ...agent, email: `${"a".repeat(10_000)}@example.com` });
    await expect(error).toHaveText(INVALID_CREDENTIALS);
    await expect(submit).toBeEnabled();
  });

  test("banned user is told only when the password is correct", async ({
    page,
    adminApi,
    agent,
  }) => {
    await authPost(adminApi, "/admin/ban-user", { userId: agent.id });
    const { error } = loginForm(page);

    await submitLogin(page, { ...agent, password: "wrong-password" });
    await expect(error).toHaveText(INVALID_CREDENTIALS);

    await page.reload();
    await submitLogin(page, agent);
    await expect(error).toContainText("You have been banned");
    await expectLoginPage(page);
  });

  test("banned user can log in again after being unbanned", async ({ page, adminApi, agent }) => {
    await authPost(adminApi, "/admin/ban-user", { userId: agent.id });
    await submitLogin(page, agent);
    await expect(loginForm(page).error).toContainText("You have been banned");

    await authPost(adminApi, "/admin/unban-user", { userId: agent.id });
    await loginForm(page).submit.click();

    await expectHomePage(page, agent.name);
  });

  test("temporary ban ends by itself", async ({ page, adminApi, agent }) => {
    await authPost(adminApi, "/admin/ban-user", { userId: agent.id, banExpiresIn: 3 });
    await submitLogin(page, agent);
    await expect(loginForm(page).error).toContainText("You have been banned");

    // Keep retrying until the ban has expired.
    await expect(async () => {
      await loginForm(page).submit.click({ timeout: 1000 });
      await expectHomePage(page, agent.name, { timeout: 1000 });
    }).toPass({ timeout: 15_000 });
  });

  test("old password stops working after the admin sets a new one", async ({
    page,
    adminApi,
    agent,
  }) => {
    const newPassword = `New-${agent.password}`;
    await authPost(adminApi, "/admin/set-user-password", { userId: agent.id, newPassword });

    await submitLogin(page, agent);
    await expect(loginForm(page).error).toHaveText(INVALID_CREDENTIALS);

    await submitLogin(page, { ...agent, password: newPassword });
    await expectHomePage(page, agent.name);
  });
});

test.describe("server problems", () => {
  test("server error without a message shows a general error", async ({ page, agent }) => {
    await page.route(SIGN_IN_URL, (route) => route.fulfill({ status: 500 }));
    await submitLogin(page, agent);

    await expect(loginForm(page).error).toHaveText("Could not sign in. Please try again.");
    await expectLoginPage(page);
  });

  test("network failure shows an error, and retrying works", async ({ page, agent }) => {
    await page.route(SIGN_IN_URL, (route) => route.abort());
    await submitLogin(page, agent);
    await expect(loginForm(page).error).toHaveText("Cannot reach the server. Please try again.");

    await page.unroute(SIGN_IN_URL);
    await loginForm(page).submit.click();
    await expectHomePage(page, agent.name);
  });
});
