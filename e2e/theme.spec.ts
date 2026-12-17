// Light / dark mode: the button is at the top right of signed-in pages (in the top bar on
// phones). The login page has none but follows the saved choice, or the computer's setting.
import { admin, signInByApi } from "./helpers/auth";
import { expect, test } from "./helpers/test";

test("the login page has no button and starts light by default", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/login");

  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect(page.getByRole("button", { name: /^Switch to / })).toHaveCount(0);
});

test("follows the computer's dark setting when nothing is saved", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/login");

  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("the mode chosen in the app is kept after a reload and on the login page", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await signInByApi(context.request, admin);
  await page.goto("/tickets");

  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);

  // Signed out: the login page still uses the saved choice.
  await context.clearCookies();
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("switching back to light mode in the app is kept too", async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await signInByApi(context.request, admin);
  await page.goto("/");

  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});
