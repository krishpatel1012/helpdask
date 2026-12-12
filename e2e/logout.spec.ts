import {
  admin,
  expectHomePage,
  expectLoggedIn,
  expectLoggedOut,
  expectLoginPage,
  getSessionCookie,
  SESSION_COOKIE,
  signInByApi,
} from "./helpers/auth";
import { expect, test } from "./helpers/test";

test("signing out ends the session on the server", async ({ page, context, agent, newApi }) => {
  await signInByApi(context.request, agent);
  const { value } = await getSessionCookie(context);
  // A copy of the cookie, as if it was stolen before signing out.
  const copiedCookie = await newApi({ Cookie: `${SESSION_COOKIE}=${value}` });
  await expectLoggedIn(copiedCookie, agent);

  await page.goto("/");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expectLoginPage(page);

  await expectLoggedOut(copiedCookie);
  expect((await context.cookies()).map(({ name }) => name)).not.toContain(SESSION_COOKIE);
  await page.reload();
  await expectLoginPage(page);
});

test("the back button does not show protected pages after signing out", async ({
  page,
  context,
}) => {
  await signInByApi(context.request, admin);
  await page.goto("/");
  await page.getByRole("link", { name: "Users" }).click();
  await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expectLoginPage(page);

  await page.goBack();

  await expectLoginPage(page);
  await expect(page.getByRole("navigation")).toBeHidden();
});

test("signing out in one tab signs out the other tabs", async ({ page, context, agent }) => {
  await signInByApi(context.request, agent);
  await page.goto("/");
  const otherTab = await context.newPage();
  await otherTab.goto("/");
  await expectHomePage(otherTab, agent.name);

  await page.getByRole("button", { name: "Sign out" }).click();

  await expectLoginPage(page);
  await expectLoginPage(otherTab);
});

test("signing out on one device keeps other devices logged in", async ({
  page,
  context,
  agent,
  newApi,
}) => {
  const otherDevice = await newApi();
  await signInByApi(otherDevice, agent);
  await signInByApi(context.request, agent);
  await page.goto("/");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expectLoginPage(page);

  await expectLoggedIn(otherDevice, agent);
});

test("the button is disabled while signing out", async ({ page, context, agent }) => {
  await signInByApi(context.request, agent);
  await page.goto("/");
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/auth/sign-out", async (route) => {
    await released;
    await route.continue();
  });

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Signing out..." })).toBeDisabled();
  release();

  await expectLoginPage(page);
});

for (const failure of ["server error", "network failure"]) {
  // The session is still active, so showing the login page would mislead the user.
  test(`${failure} while signing out keeps the user logged in, and retrying works`, async ({
    page,
    context,
  }) => {
    await signInByApi(context.request, admin);
    await page.goto("/users");
    await page.route("**/api/auth/sign-out", (route) =>
      failure === "server error" ? route.fulfill({ status: 500 }) : route.abort(),
    );
    await page.getByRole("button", { name: "Sign out" }).click();
    await expectHomePage(page);
    await expectLoggedIn(context.request, admin);

    await page.unroute("**/api/auth/sign-out");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expectLoginPage(page);
    await expectLoggedOut(context.request);
  });
}
