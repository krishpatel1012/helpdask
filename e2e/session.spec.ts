import {
  admin,
  authPost,
  createUser,
  expectHomePage,
  expectLoggedIn,
  expectLoggedOut,
  expectLoginPage,
  getSessionCookie,
  Role,
  SESSION_COOKIE,
  signInByApi,
  submitLogin,
} from "./helpers/auth";
import { expect, test } from "./helpers/test";

test("session survives a reload and is shared with new tabs", async ({ page, context, agent }) => {
  await signInByApi(context.request, agent);
  await page.goto("/");
  await expectHomePage(page, agent.name);

  await page.reload();
  await expectHomePage(page, agent.name);

  const newTab = await context.newPage();
  await newTab.goto("/");
  await expectHomePage(newTab, agent.name);
});

test("separate browsers have separate sessions", async ({ page, context, browser, agent }) => {
  await signInByApi(context.request, agent);
  const otherContext = await browser.newContext();
  try {
    const otherPage = await otherContext.newPage();
    await otherPage.goto("/");
    await expectLoginPage(otherPage);

    await submitLogin(otherPage, admin);
    await expectHomePage(otherPage);

    await page.goto("/");
    await expectHomePage(page, agent.name);
    await expectLoggedIn(otherContext.request, admin);
  } finally {
    await otherContext.close();
  }
});

test("session cookie is HttpOnly, SameSite=Lax and lasts 7 days", async ({
  page,
  context,
  agent,
}) => {
  await page.goto("/login");
  await submitLogin(page, agent);
  await expectHomePage(page, agent.name);

  const cookie = await getSessionCookie(context);
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
  const daysLeft = (cookie.expires - Date.now() / 1000) / (24 * 60 * 60);
  expect(daysLeft).toBeCloseTo(7, 1);
  expect(await page.evaluate(() => document.cookie)).not.toContain(SESSION_COOKIE);
});

test("login replaces a session cookie that was already in the browser", async ({
  page,
  context,
  agent,
}) => {
  await page.goto("/login");
  const { origin } = new URL(page.url());
  await context.addCookies([{ name: SESSION_COOKIE, value: "planted-value", url: origin }]);
  await submitLogin(page, agent);
  await expectHomePage(page, agent.name);

  expect((await getSessionCookie(context)).value).not.toContain("planted-value");
});

test.describe("invalid cookie", () => {
  test.beforeEach(async ({ page, context, agent }) => {
    await signInByApi(context.request, agent);
    await page.goto("/");
    await expectHomePage(page, agent.name);
  });

  // The cookie value is "<token>.<signature>". Change one character of either part.
  const changeFirst = (text: string) => (text.startsWith("A") ? "B" : "A") + text.slice(1);
  for (const part of ["token", "signature"]) {
    test(`changing the ${part} logs the user out`, async ({ page, context }) => {
      const cookie = await getSessionCookie(context);
      const [token = "", signature = ""] = cookie.value.split(".");
      const value =
        part === "token"
          ? `${changeFirst(token)}.${signature}`
          : `${token}.${changeFirst(signature)}`;
      await context.addCookies([{ ...cookie, value }]);

      await page.reload();
      await expectLoginPage(page);
      await expectLoggedOut(context.request);
    });
  }

  test("removing the cookie logs the user out", async ({ page, context }) => {
    await context.clearCookies({ name: SESSION_COOKIE });

    await page.reload();
    await expectLoginPage(page);
  });
});

test.describe("admin changes a user who is logged in", () => {
  const actions = [
    { name: "revoking all sessions", path: "/admin/revoke-user-sessions" },
    { name: "banning the user", path: "/admin/ban-user" },
    { name: "deleting the user", path: "/admin/remove-user" },
  ];
  for (const { name, path } of actions) {
    test(`${name} logs the user out`, async ({ page, context, adminApi, agent }) => {
      await signInByApi(context.request, agent);
      await page.goto("/");
      await expectHomePage(page, agent.name);

      await authPost(adminApi, path, { userId: agent.id });

      await expectLoggedOut(context.request);
      await page.reload();
      await expectLoginPage(page);
    });
  }

  test("an open page notices a revoked session when the user returns to the tab", async ({
    page,
    context,
    adminApi,
    agent,
  }) => {
    await signInByApi(context.request, agent);
    await page.goto("/");
    await expectHomePage(page, agent.name);
    await authPost(adminApi, "/admin/revoke-user-sessions", { userId: agent.id });

    // Headless tabs are always visible, so send the event a real tab switch would send.
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

    await expectLoginPage(page);
  });

  test("changing an admin to an agent removes admin access at once", async ({
    page,
    context,
    adminApi,
  }) => {
    const user = await createUser(adminApi, { role: Role.Admin });
    await signInByApi(context.request, user);
    await page.goto("/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();

    await authPost(adminApi, "/admin/set-role", { userId: user.id, role: Role.Agent });

    expect((await context.request.get("/api/auth/admin/list-users")).status()).toBe(403);
    await page.reload();
    await expectHomePage(page, user.name);
    await expect(page.getByRole("link", { name: "Users" })).toBeHidden();
  });
});
