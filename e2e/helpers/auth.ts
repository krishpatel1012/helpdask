import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import {
  expect,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from "@playwright/test";

export const SESSION_COOKIE = "better-auth.session_token";
export const INVALID_CREDENTIALS = "Invalid email or password.";

// Keep in sync with the Role enum in server/src/lib/permissions.ts.
export enum Role {
  Admin = "admin",
  Agent = "agent",
}

export type Credentials = { email: string; password: string };
export type TestUser = Credentials & { id: string; name: string };

function readAdminCredentials(): Credentials {
  const env = parseEnv(readFileSync("server/.env.test", "utf8"));
  const email = env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in server/.env.test");
  }
  return { email, password };
}

// The only seeded user.
export const admin = readAdminCredentials();

export function uniqueEmail(prefix = "user") {
  return `${prefix}-${randomUUID()}@example.com`;
}

// POST to a Better Auth endpoint and fail with the server's answer if it is not OK.
export async function authPost(api: APIRequestContext, path: string, data: object = {}) {
  const response = await api.post(`/api/auth${path}`, { data });
  expect(response.ok(), `${path}: ${response.status()} ${await response.text()}`).toBe(true);
  return response;
}

// Logs in through the API. With `context.request` this also logs in that browser context.
export async function signInByApi(api: APIRequestContext, { email, password }: Credentials) {
  await authPost(api, "/sign-in/email", { email, password });
}

export async function createUser(
  adminApi: APIRequestContext,
  options: { role?: Role; name?: string; password?: string } = {},
): Promise<TestUser> {
  const user = {
    email: uniqueEmail(options.role ?? Role.Agent),
    password: options.password ?? `Pw-${randomUUID()}`,
    name: options.name ?? `Test User ${randomUUID().slice(0, 8)}`,
  };
  const response = await authPost(adminApi, "/admin/create-user", {
    ...user,
    role: options.role ?? Role.Agent,
  });
  const body = (await response.json()) as { user: { id: string } };
  return { ...user, id: body.user.id };
}

export function loginForm(page: Page) {
  return {
    email: page.getByLabel("Email"),
    password: page.getByLabel("Password"),
    submit: page.getByRole("button", { name: "Sign in" }),
    error: page.getByRole("alert"),
  };
}

// Fills in and submits the login form on the current page.
export async function submitLogin(page: Page, { email, password }: Credentials) {
  const form = loginForm(page);
  await form.email.fill(email);
  await form.password.fill(password);
  await form.submit.click();
}

export async function expectLoginPage(page: Page) {
  await expect(page).toHaveURL("/login");
  await expect(loginForm(page).submit).toBeVisible();
}

// The home page's heading: "Good morning, Riya" (the greeting depends on the time of day).
export function homeHeading(name?: string) {
  const greeting = "^Good (morning|afternoon|evening), ";
  const escaped = name?.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(escaped ? `${greeting}${escaped}$` : greeting);
}

export async function expectHomePage(
  page: Page,
  name?: string,
  options?: { timeout?: number },
) {
  await expect(page.getByRole("heading", { level: 1, name: homeHeading(name) })).toBeVisible(
    options,
  );
  await expect(page).toHaveURL("/");
}

export async function expectLoggedIn(api: APIRequestContext, { email }: { email: string }) {
  const response = await api.get("/api/me");
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ user: { email } });
}

export async function expectLoggedOut(api: APIRequestContext) {
  const response = await api.get("/api/me");
  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({ error: "Unauthorized" });
}

export async function getSessionCookie(context: BrowserContext) {
  const cookie = (await context.cookies()).find(({ name }) => name === SESSION_COOKIE);
  if (!cookie) throw new Error(`No ${SESSION_COOKIE} cookie in this browser context`);
  return cookie;
}
