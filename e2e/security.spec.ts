import { signInByApi } from "./helpers/auth";
import { createTicket } from "./helpers/inbound-email";
import { expect, test } from "./helpers/test";

const UNTRUSTED_ORIGIN = "https://evil.example";

test("responses forbid framing and type guessing, and don't name the framework", async ({
  request,
}) => {
  for (const path of ["/api/health", "/api/no-such-route"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["content-security-policy"], path).toBe("frame-ancestors 'none'");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["x-powered-by"], path).toBeUndefined();
  }
});

test("another site can't change data with a logged-in user's cookie", async ({
  newApi,
  agent,
  request,
}) => {
  const ticket = await createTicket(request);
  // Logged in from the client's origin, then the same cookie sent from another site.
  const api = await newApi();
  await signInByApi(api, agent);
  const evil = { headers: { Origin: UNTRUSTED_ORIGIN } };

  const writes = [
    api.patch(`/api/tickets/${ticket.id}`, { ...evil, data: { status: "Closed" } }),
    api.post(`/api/tickets/${ticket.id}/replies`, { ...evil, data: { body: "Hacked" } }),
    api.post("/api/notifications/read-all", evil),
  ];
  for (const response of await Promise.all(writes)) {
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual({ error: "Request from an untrusted origin." });
  }

  // Nothing changed, and the same requests from the client's origin still work.
  const detail = await (await api.get(`/api/tickets/${ticket.id}`)).json();
  expect(detail.ticket).toMatchObject({ status: "Open", replies: [] });
  expect(
    (await api.patch(`/api/tickets/${ticket.id}`, { data: { status: "Closed" } })).status(),
  ).toBe(200);
  // Reads from another site are not blocked here: the browser keeps their answers from it.
  expect((await api.get(`/api/tickets/${ticket.id}`, evil)).status()).toBe(200);
});
