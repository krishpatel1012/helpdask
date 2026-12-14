import { admin, createUser, Role, signInByApi } from "./helpers/auth";
import { expect, test } from "./helpers/test";

test.describe("GET /api/users", () => {
  test("admin gets all users without secrets", async ({ adminApi, agent }) => {
    const response = await adminApi.get("/api/users");

    expect(response.status()).toBe(200);
    const { users, ...rest } = await response.json();
    expect(rest).toEqual({});
    expect(users).toContainEqual(
      expect.objectContaining({ email: admin.email, role: Role.Admin, banned: false }),
    );
    expect(users).toContainEqual(
      expect.objectContaining({ id: agent.id, email: agent.email, name: agent.name, role: Role.Agent }),
    );
    // Fails when a new field is exposed, so that it gets reviewed.
    for (const user of users) {
      expect(Object.keys(user).sort()).toEqual([
        "banned",
        "createdAt",
        "email",
        "id",
        "name",
        "role",
      ]);
    }
  });

  test("an agent gets 403", async ({ newApi, agent }) => {
    const api = await newApi();
    await signInByApi(api, agent);
    const response = await api.get("/api/users");

    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual({ error: "Forbidden" });
  });

  test("a logged-out visitor gets 401", async ({ request }) => {
    const response = await request.get("/api/users");

    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });
});

test.describe("users page", () => {
  test("admin sees admins and agents in the table", async ({ page, context, adminApi }) => {
    const agent = await createUser(adminApi);
    const otherAdmin = await createUser(adminApi, { role: Role.Admin });
    await signInByApi(context.request, admin);
    await page.goto("/users");

    const table = page.getByRole("table", { name: "Users" });
    const agentRow = table.getByRole("row").filter({ hasText: agent.email });
    await expect(agentRow).toContainText(agent.name);
    await expect(agentRow).toContainText("Agent");
    await expect(agentRow).toContainText("Active");
    const adminRow = table.getByRole("row").filter({ hasText: otherAdmin.email });
    await expect(adminRow).toContainText("Admin");
  });

  test("admin sees an error when the users cannot be loaded", async ({ page, context }) => {
    await signInByApi(context.request, admin);
    await page.route("**/api/users", (route) => route.fulfill({ status: 500 }));
    await page.goto("/users");

    await expect(page.getByRole("alert")).toContainText("Could not load the users");
  });

  test("clicking the app name in the navbar goes to the home page", async ({ page, context }) => {
    await signInByApi(context.request, admin);
    await page.goto("/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();

    await page.getByRole("navigation").getByRole("link", { name: "Ticket Man" }).click();

    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { level: 1, name: /^Welcome, / })).toBeVisible();
  });

  test("agent sees no Users link in the navbar", async ({ page, context, agent }) => {
    await signInByApi(context.request, agent);
    await page.goto("/");

    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
    await expect(page.getByRole("navigation").getByRole("link", { name: "Users" })).toBeHidden();
  });
});
