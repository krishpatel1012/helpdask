import type { APIRequestContext } from "@playwright/test";
import {
  admin,
  createUser,
  expectLoggedIn,
  expectLoggedOut,
  Role,
  SESSION_COOKIE,
  signInByApi,
  uniqueEmail,
} from "./helpers/auth";
import { expect, test } from "./helpers/test";

const UNTRUSTED_ORIGIN = "https://evil.example";

test.describe("GET /api/me", () => {
  test("returns 401 without a session", async ({ request }) => {
    await expectLoggedOut(request);
  });

  test("returns 401 with a made-up session cookie", async ({ newApi }) => {
    await expectLoggedOut(await newApi({ Cookie: `${SESSION_COOKIE}=made-up.signature` }));
  });

  test("returns the logged-in user without secrets", async ({ newApi, agent }) => {
    const api = await newApi();
    await signInByApi(api, agent);
    const response = await api.get("/api/me");

    expect(response.status()).toBe(200);
    const { user, ...rest } = await response.json();
    expect(rest).toEqual({});
    expect(user).toMatchObject({
      id: agent.id,
      email: agent.email,
      name: agent.name,
      role: Role.Agent,
    });
    // Fails when a new field is exposed, so that it gets reviewed.
    expect(Object.keys(user).sort()).toEqual([
      "banExpires",
      "banReason",
      "banned",
      "createdAt",
      "email",
      "emailVerified",
      "id",
      "image",
      "name",
      "role",
      "updatedAt",
    ]);
  });
});

test.describe("sign-up", () => {
  test("public sign-up is rejected and creates no account", async ({ newApi }) => {
    const api = await newApi();
    const user = { email: uniqueEmail("signup"), password: "Some-password-1" };
    const signUp = await api.post("/api/auth/sign-up/email", { data: { ...user, name: "New" } });
    expect(signUp.status()).toBe(400);
    expect(await signUp.json()).toMatchObject({ code: "EMAIL_PASSWORD_SIGN_UP_DISABLED" });

    const signIn = await api.post("/api/auth/sign-in/email", { data: user });
    expect(signIn.status()).toBe(401);
  });
});

test.describe("sign-in requests", () => {
  test("malformed bodies are rejected without a server error", async ({ newApi }) => {
    const api = await newApi();
    const bodies = [
      {},
      { email: admin.email },
      { email: { contains: "@" }, password: { not: "" } },
      { email: [admin.email], password: [admin.password] },
      { email: admin.email, password: null },
    ];
    for (const data of bodies) {
      const response = await api.post("/api/auth/sign-in/email", { data });
      expect(response.status()).toBe(400);
      expect(response.headers()["set-cookie"]).toBeUndefined();
    }
  });

  for (const origin of [UNTRUSTED_ORIGIN, "null"]) {
    test(`correct credentials from origin "${origin}" are rejected`, async ({ newApi, agent }) => {
      const api = await newApi({ Origin: origin });
      const response = await api.post("/api/auth/sign-in/email", {
        data: { email: agent.email, password: agent.password },
      });

      expect(response.status()).toBe(403);
      expect(response.headers()["set-cookie"]).toBeUndefined();
      await expectLoggedOut(api);
    });
  }

  test("redirecting to another site after sign-in is rejected", async ({ newApi, agent }) => {
    const api = await newApi();
    const response = await api.post("/api/auth/sign-in/email", {
      data: { email: agent.email, password: agent.password, callbackURL: UNTRUSTED_ORIGIN },
    });

    expect(response.status()).toBe(403);
    await expectLoggedOut(api);
  });
});

test("another site cannot sign the user out", async ({ newApi, agent }) => {
  const api = await newApi();
  await signInByApi(api, agent);
  const response = await api.post("/api/auth/sign-out", {
    data: {},
    headers: { Origin: UNTRUSTED_ORIGIN },
  });

  expect(response.status()).toBe(403);
  await expectLoggedIn(api, agent);
});

test.describe("admin endpoints", () => {
  // Calls every user-management endpoint on `userId` and returns the status codes.
  async function callAdminEndpoints(api: APIRequestContext, userId: string) {
    const newUser = { email: uniqueEmail("denied"), password: "Some-password-1", name: "Denied" };
    const posts: Record<string, object> = {
      "create-user": { ...newUser, role: Role.Admin },
      "set-role": { userId, role: Role.Admin },
      "update-user": { userId, data: { name: "Changed" } },
      "set-user-password": { userId, newPassword: "Changed-password-1" },
      "ban-user": { userId },
      "unban-user": { userId },
      "impersonate-user": { userId },
      "list-user-sessions": { userId },
      "revoke-user-sessions": { userId },
      "remove-user": { userId },
    };
    const statuses: Record<string, number> = {
      "list-users": (await api.get("/api/auth/admin/list-users")).status(),
      "get-user": (await api.get("/api/auth/admin/get-user", { params: { id: userId } })).status(),
    };
    for (const [name, data] of Object.entries(posts)) {
      statuses[name] = (await api.post(`/api/auth/admin/${name}`, { data })).status();
    }
    return statuses;
  }

  test("an agent gets 403 on all of them and changes nothing", async ({
    newApi,
    adminApi,
    agent,
  }) => {
    const victim = await createUser(adminApi);
    const victimApi = await newApi();
    await signInByApi(victimApi, victim);
    const agentApi = await newApi();
    await signInByApi(agentApi, agent);

    const statuses = await callAdminEndpoints(agentApi, victim.id);

    for (const [name, status] of Object.entries(statuses)) {
      expect.soft(status, name).toBe(403);
    }
    const me = await (await victimApi.get("/api/me")).json();
    expect(me.user).toMatchObject({ name: victim.name, role: Role.Agent, banned: false });
    await signInByApi(await newApi(), victim);
  });

  test("a logged-out visitor gets 401 on all of them", async ({ newApi, agent }) => {
    const statuses = await callAdminEndpoints(await newApi(), agent.id);

    for (const [name, status] of Object.entries(statuses)) {
      expect.soft(status, name).toBe(401);
    }
  });

  test("an agent cannot make themselves admin", async ({ newApi, agent }) => {
    const api = await newApi();
    await signInByApi(api, agent);

    const setRole = await api.post("/api/auth/admin/set-role", {
      data: { userId: agent.id, role: Role.Admin },
    });
    expect(setRole.status()).toBe(403);
    // The endpoint for editing your own profile must not accept a role.
    const updateUser = await api.post("/api/auth/update-user", { data: { role: Role.Admin } });
    expect(updateUser.status()).toBe(400);

    const me = await (await api.get("/api/me")).json();
    expect(me.user.role).toBe(Role.Agent);
  });

  test("an admin cannot ban or delete their own account", async ({ newApi, adminApi }) => {
    const user = await createUser(adminApi, { role: Role.Admin });
    const api = await newApi();
    await signInByApi(api, user);

    for (const name of ["ban-user", "remove-user"]) {
      const response = await api.post(`/api/auth/admin/${name}`, { data: { userId: user.id } });
      expect(response.status(), name).toBe(400);
    }
    await expectLoggedIn(api, user);
  });

  test("duplicate email and unknown role are rejected when creating a user", async ({
    adminApi,
    agent,
  }) => {
    const create = (data: object) =>
      adminApi.post("/api/auth/admin/create-user", {
        data: { email: uniqueEmail(), password: "Some-password-1", name: "New", ...data },
      });

    expect((await create({ email: agent.email.toUpperCase() })).status()).toBe(400);
    expect((await create({ role: "superuser" })).status()).toBe(400);
  });
});
