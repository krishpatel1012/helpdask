import { admin, createUser, homeHeading, Role, signInByApi, uniqueEmail } from "./helpers/auth";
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
        "image",
        "name",
        "role",
      ]);
    }
  });

  test("does not list the AI agent, which can't be edited or deleted either", async ({ adminApi }) => {
    const { users } = await (await adminApi.get("/api/users")).json();
    expect(users).not.toContainEqual(expect.objectContaining({ id: "ai-agent" }));

    expect((await adminApi.delete("/api/users/ai-agent")).status()).toBe(404);
    const edit = await adminApi.patch("/api/users/ai-agent", {
      data: { name: "Not AI", email: uniqueEmail() },
    });
    expect(edit.status()).toBe(404);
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
      "image",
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

test.describe("PATCH /api/users/:id", () => {
  const newPassword = "New-secret-password-1";

  function edit(user: { name: string; email: string }, changes: object = {}) {
    return { name: user.name, email: user.email, ...changes };
  }

  test("admin changes name and email", async ({ adminApi, agent }) => {
    const email = uniqueEmail("edited");
    const response = await adminApi.patch(`/api/users/${agent.id}`, {
      data: { name: "Edited Name", email },
    });

    expect(response.status()).toBe(200);
    const { user, ...rest } = await response.json();
    expect(rest).toEqual({});
    // Fails when a new field is exposed, so that it gets reviewed.
    expect(Object.keys(user).sort()).toEqual([
      "banned",
      "createdAt",
      "email",
      "id",
      "image",
      "name",
      "role",
    ]);
    expect(user).toMatchObject({ id: agent.id, name: "Edited Name", email, role: Role.Agent });
  });

  test("the role cannot be changed", async ({ adminApi, agent }) => {
    const response = await adminApi.patch(`/api/users/${agent.id}`, {
      data: edit(agent, { role: Role.Admin }),
    });

    expect(response.status()).toBe(200);
    expect((await response.json()).user.role).toBe(Role.Agent);
  });

  test("an empty password keeps the current password", async ({ adminApi, agent, newApi }) => {
    const response = await adminApi.patch(`/api/users/${agent.id}`, {
      data: edit(agent, { name: "Same Password", password: "" }),
    });

    expect(response.status()).toBe(200);
    await signInByApi(await newApi(), agent);
  });

  test("a new password replaces the old one", async ({ adminApi, agent, newApi }) => {
    const response = await adminApi.patch(`/api/users/${agent.id}`, {
      data: edit(agent, { password: newPassword }),
    });

    expect(response.status()).toBe(200);
    await signInByApi(await newApi(), { email: agent.email, password: newPassword });
    const old = await (await newApi()).post("/api/auth/sign-in/email", {
      data: { email: agent.email, password: agent.password },
    });
    expect(old.status()).toBe(401);
  });

  test("a new password logs the user out", async ({ adminApi, agent, newApi }) => {
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);
    expect((await agentApi.get("/api/me")).status()).toBe(200);

    await adminApi.patch(`/api/users/${agent.id}`, {
      data: edit(agent, { password: newPassword }),
    });

    expect((await agentApi.get("/api/me")).status()).toBe(401);
  });

  test("a taken email gets 409", async ({ adminApi, agent }) => {
    const other = await createUser(adminApi);
    const response = await adminApi.patch(`/api/users/${agent.id}`, {
      data: edit(agent, { email: other.email }),
    });

    expect(response.status()).toBe(409);
    expect(await response.json()).toEqual({ error: "A user with this email already exists." });
  });

  test("invalid input gets 400 with a message per field", async ({ adminApi, agent }) => {
    const response = await adminApi.patch(`/api/users/${agent.id}`, {
      data: { name: "Al", email: "bad", password: "short" },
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

  test("an unknown user gets 404", async ({ adminApi }) => {
    const response = await adminApi.patch("/api/users/no-such-user", {
      data: { name: "Nobody", email: uniqueEmail() },
    });

    expect(response.status()).toBe(404);
    expect(await response.json()).toEqual({ error: "User not found." });
  });

  test("an agent gets 403", async ({ newApi, agent }) => {
    const api = await newApi();
    await signInByApi(api, agent);
    const response = await api.patch(`/api/users/${agent.id}`, {
      data: edit(agent, { name: "Agent Edits Self" }),
    });

    expect(response.status()).toBe(403);
  });

  test("a logged-out visitor gets 401", async ({ request, agent }) => {
    const response = await request.patch(`/api/users/${agent.id}`, { data: edit(agent) });

    expect(response.status()).toBe(401);
  });
});

test.describe("DELETE /api/users/:id", () => {
  test("admin deletes an agent, who disappears from the list", async ({ adminApi, agent }) => {
    const response = await adminApi.delete(`/api/users/${agent.id}`);

    expect(response.status()).toBe(204);
    const { users } = await (await adminApi.get("/api/users")).json();
    expect(users).not.toContainEqual(expect.objectContaining({ id: agent.id }));
  });

  test("a deleted user cannot sign in", async ({ adminApi, agent, newApi }) => {
    await adminApi.delete(`/api/users/${agent.id}`);

    const response = await (await newApi()).post("/api/auth/sign-in/email", {
      data: { email: agent.email, password: agent.password },
    });
    expect(response.status()).toBe(401);
  });

  test("a deleted user is logged out at once", async ({ adminApi, agent, newApi }) => {
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);
    expect((await agentApi.get("/api/me")).status()).toBe(200);

    await adminApi.delete(`/api/users/${agent.id}`);

    expect((await agentApi.get("/api/me")).status()).toBe(401);
  });

  test("an admin cannot be deleted", async ({ adminApi }) => {
    const otherAdmin = await createUser(adminApi, { role: Role.Admin });
    const response = await adminApi.delete(`/api/users/${otherAdmin.id}`);

    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual({ error: "Admins can't be deleted." });
  });

  test("admins cannot delete themselves", async ({ adminApi }) => {
    const { user: me } = await (await adminApi.get("/api/me")).json();
    const response = await adminApi.delete(`/api/users/${me.id}`);

    expect(response.status()).toBe(400);
    expect((await adminApi.get("/api/me")).status()).toBe(200);
  });

  test("an unknown or already deleted user gets 404", async ({ adminApi, agent }) => {
    expect((await adminApi.delete("/api/users/no-such-user")).status()).toBe(404);

    await adminApi.delete(`/api/users/${agent.id}`);
    const again = await adminApi.delete(`/api/users/${agent.id}`);
    expect(again.status()).toBe(404);
    expect(await again.json()).toEqual({ error: "User not found." });
  });

  test("a deleted user cannot be edited", async ({ adminApi, agent }) => {
    await adminApi.delete(`/api/users/${agent.id}`);

    const response = await adminApi.patch(`/api/users/${agent.id}`, {
      data: { name: "Back Again", email: agent.email },
    });
    expect(response.status()).toBe(404);
  });

  test("a deleted user's email stays taken", async ({ adminApi, agent }) => {
    await adminApi.delete(`/api/users/${agent.id}`);

    const response = await adminApi.post("/api/users", {
      data: { name: "Same Email", email: agent.email, password: "Secret-password-1" },
    });
    expect(response.status()).toBe(409);
    expect(await response.json()).toEqual({
      error: "This email belonged to a deleted user and can't be used again.",
    });
  });

  test("an agent gets 403", async ({ adminApi, newApi, agent }) => {
    const other = await createUser(adminApi);
    const api = await newApi();
    await signInByApi(api, agent);

    expect((await api.delete(`/api/users/${other.id}`)).status()).toBe(403);
  });

  test("a logged-out visitor gets 401", async ({ request, agent }) => {
    expect((await request.delete(`/api/users/${agent.id}`)).status()).toBe(401);
  });
});

// The Users page itself is unit tested (pages/UsersPage.test.tsx and the dialogs); the round
// trips through the real server are in user-management.spec.ts.
test.describe("navbar", () => {
  test("clicking the app name in the navbar goes to the home page", async ({ page, context }) => {
    await signInByApi(context.request, admin);
    await page.goto("/users");
    await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();

    await page.getByRole("navigation").getByRole("link", { name: "Ticket Management" }).click();

    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { level: 1, name: homeHeading() })).toBeVisible();
  });
});
