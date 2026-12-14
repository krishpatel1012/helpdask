import { admin, createUser, Role, signInByApi, uniqueEmail } from "./helpers/auth";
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

test.describe("POST /api/users", () => {
  const password = "Secret-password-1";

  test("admin creates an agent who can then sign in", async ({ adminApi, newApi }) => {
    const email = uniqueEmail("new");
    const response = await adminApi.post("/api/users", {
      data: { name: "  New Agent  ", email: email.toUpperCase(), password },
    });

    expect(response.status()).toBe(201);
    const { user, ...rest } = await response.json();
    expect(rest).toEqual({});
    // Fails when a new field is exposed, so that it gets reviewed.
    expect(Object.keys(user).sort()).toEqual([
      "banned",
      "createdAt",
      "email",
      "id",
      "name",
      "role",
    ]);
    expect(user).toMatchObject({ name: "New Agent", email, role: Role.Agent, banned: false });

    await signInByApi(await newApi(), { email, password });
  });

  test("a taken email gets 409", async ({ adminApi, agent }) => {
    const response = await adminApi.post("/api/users", {
      data: { name: "Someone", email: agent.email, password },
    });

    expect(response.status()).toBe(409);
    expect(await response.json()).toEqual({ error: "A user with this email already exists." });
  });

  test("invalid input gets 400 with a message per field", async ({ adminApi }) => {
    const response = await adminApi.post("/api/users", {
      data: { name: "Al", email: "not-an-email", password: "short" },
    });

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid input",
      fields: {
        name: "Name must be at least 3 characters.",
        email: "Enter a valid email address.",
        password: "Password must be at least 8 characters.",
      },
    });
  });

  test("an agent gets 403", async ({ newApi, agent }) => {
    const api = await newApi();
    await signInByApi(api, agent);
    const response = await api.post("/api/users", {
      data: { name: "Someone", email: uniqueEmail(), password },
    });

    expect(response.status()).toBe(403);
  });

  test("a logged-out visitor gets 401", async ({ request }) => {
    const response = await request.post("/api/users", {
      data: { name: "Someone", email: uniqueEmail(), password },
    });

    expect(response.status()).toBe(401);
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

  test("admin creates a user from the New user dialog", async ({ page, context }) => {
    const email = uniqueEmail("ui");
    await signInByApi(context.request, admin);
    await page.goto("/users");

    await page.getByRole("button", { name: "New user" }).click();
    const dialog = page.getByRole("dialog", { name: "New user" });
    await dialog.getByLabel("Name").fill("UI Agent");
    await dialog.getByLabel("Email").fill(email);
    await dialog.getByLabel("Password").fill("Secret-password-1");
    await dialog.getByRole("button", { name: "Create user" }).click();

    await expect(dialog).toBeHidden();
    const row = page.getByRole("table", { name: "Users" }).getByRole("row").filter({ hasText: email });
    await expect(row).toContainText("UI Agent");
    await expect(row).toContainText("Agent");
  });

  test("the New user dialog validates name and email", async ({ page, context }) => {
    await signInByApi(context.request, admin);
    await page.goto("/users");

    await page.getByRole("button", { name: "New user" }).click();
    const dialog = page.getByRole("dialog", { name: "New user" });
    await dialog.getByLabel("Name").fill("Al");
    await dialog.getByLabel("Email").fill("not-an-email");
    await dialog.getByRole("button", { name: "Create user" }).click();

    await expect(dialog).toContainText("Name must be at least 3 characters.");
    await expect(dialog).toContainText("Enter a valid email address.");
    await expect(dialog).toBeVisible();
  });

  test("agent sees no Users link in the navbar", async ({ page, context, agent }) => {
    await signInByApi(context.request, agent);
    await page.goto("/");

    await expect(page.getByRole("heading", { name: `Welcome, ${agent.name}` })).toBeVisible();
    await expect(page.getByRole("navigation").getByRole("link", { name: "Users" })).toBeHidden();
  });
});
