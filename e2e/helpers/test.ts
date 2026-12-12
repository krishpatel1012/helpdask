import { test as base, type APIRequestContext } from "@playwright/test";
import { admin, createUser, signInByApi, type TestUser } from "./auth";

type Fixtures = {
  /** Origin of the client app, which the server trusts. */
  origin: string;
  /** Creates API clients with their own cookies, separate from the browser. */
  newApi: (headers?: Record<string, string>) => Promise<APIRequestContext>;
  /** API client logged in as the seeded admin. */
  adminApi: APIRequestContext;
  /** A new agent user, created for this test only. */
  agent: TestUser;
};

export const test = base.extend<Fixtures>({
  origin: async ({ baseURL }, use) => {
    if (!baseURL) throw new Error("baseURL is not set in playwright.config.ts");
    await use(new URL(baseURL).origin);
  },
  newApi: async ({ playwright, baseURL, origin }, use) => {
    const contexts: APIRequestContext[] = [];
    await use(async (headers = {}) => {
      const api = await playwright.request.newContext({
        baseURL,
        // Better Auth rejects POST requests that have a cookie but no trusted origin.
        extraHTTPHeaders: { Origin: origin, ...headers },
      });
      contexts.push(api);
      return api;
    });
    await Promise.all(contexts.map((api) => api.dispose()));
  },
  adminApi: async ({ newApi }, use) => {
    const api = await newApi();
    await signInByApi(api, admin);
    await use(api);
  },
  agent: async ({ adminApi }, use) => {
    await use(await createUser(adminApi));
  },
});

export { expect } from "@playwright/test";
