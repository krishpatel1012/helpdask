// Light / dark mode button (navbar and login page).
import { admin, signInByApi } from "./helpers/auth";
import { expect, test } from "./helpers/test";

test("the login page has the button and starts light by default", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/login");

  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect(page.getByRole("button", { name: "Switch to dark mode" })).toBeVisible();
});

test("follows the computer's dark setting when nothing is saved", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/login");

  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
});

test("the chosen mode is kept after a reload and after logging in", async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/login");

  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await signInByApi(context.request, admin);
  await page.goto("/tickets");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(
    page.getByRole("navigation").getByRole("button", { name: "Switch to light mode" }),
  ).toBeVisible();
});

test("switching back to light mode from the navbar is kept too", async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await signInByApi(context.request, admin);
  await page.goto("/");

  await page.getByRole("navigation").getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);

  await page.reload();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});
