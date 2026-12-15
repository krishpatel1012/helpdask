import { admin, expectHomePage, expectLoginPage, signInByApi } from "./helpers/auth";
import { expect, test } from "./helpers/test";

test.describe("logged out", () => {
  for (const path of ["/", "/users", "/tickets", "/tickets/1", "/no-such-page"]) {
    test(`${path} redirects to the login page`, async ({ page }) => {
      await page.goto(path);

      await expectLoginPage(page);
      await expect(page.getByRole("navigation")).toBeHidden();
    });
  }

  test("protected content stays hidden while the session is being checked", async ({ page }) => {
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/auth/get-session", async (route) => {
      await released;
      await route.continue();
    });
    await page.goto("/users");

    await expect(page.getByRole("status", { name: "Loading" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Users" })).toBeHidden();
    await expect(page.getByRole("navigation")).toBeHidden();
    release();
    await expectLoginPage(page);
  });
});

test("a failing session check does not open protected pages", async ({ page, context }) => {
  await signInByApi(context.request, admin);
  await page.route("**/api/auth/get-session", (route) => route.fulfill({ status: 500 }));
  await page.goto("/users");

  await expectLoginPage(page);
});

test.describe("agent", () => {
  test.beforeEach(async ({ context, agent }) => {
    await signInByApi(context.request, agent);
  });

  // The router ignores case and trailing slashes, so the guard must too.
  for (const path of ["/users", "/USERS/"]) {
    test(`opening admin-only ${path} redirects to the home page`, async ({ page, agent }) => {
      await page.goto(path);

      await expectHomePage(page, agent.name);
      await expect(page.getByRole("heading", { name: "Users" })).toBeHidden();
    });
  }

  for (const path of ["/login", "/no-such-page"]) {
    test(`opening ${path} while logged in redirects to the home page`, async ({ page, agent }) => {
      await page.goto(path);

      await expectHomePage(page, agent.name);
    });
  }
});

test("admin can open the users page directly", async ({ page, context }) => {
  await signInByApi(context.request, admin);
  await page.goto("/users");

  await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
  await expect(page).toHaveURL("/users");
});
