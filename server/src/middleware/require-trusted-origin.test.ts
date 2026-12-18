import { describe, expect, mock, test } from "bun:test";
import type { Request, Response } from "express";

process.env.TRUSTED_ORIGINS = "http://localhost:5180";
process.env.BETTER_AUTH_URL = "https://app.example.com/api/auth";
mock.module("../lib/auth", () => ({ trustedOrigins: ["http://localhost:5180"] }));
const { requireTrustedOrigin } = await import("./require-trusted-origin");

function run(method: string, headers: Record<string, string>) {
  const req = { method, get: (name: string) => headers[name.toLowerCase()] } as Request;
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  const next = mock();
  requireTrustedOrigin(req, res as unknown as Response, next);
  return { status: res.statusCode, body: res.body, passed: next.mock.calls.length === 1 };
}

describe("requireTrustedOrigin", () => {
  test.each(["POST", "PATCH", "PUT", "DELETE"])("refuses a %s from another site", (method) => {
    expect(run(method, { origin: "https://evil.example" })).toEqual({
      status: 403,
      body: { error: "Request from an untrusted origin." },
      passed: false,
    });
  });

  test("refuses the origin null (sandboxed frames, file: pages)", () => {
    expect(run("POST", { origin: "null" }).passed).toBe(false);
  });

  test("refuses a write the browser marks cross-site, even without an Origin", () => {
    expect(run("POST", { "sec-fetch-site": "cross-site" }).passed).toBe(false);
  });

  test.each([
    ["the client origin", { origin: "http://localhost:5180", "sec-fetch-site": "same-origin" }],
    ["the server's own origin (production)", { origin: "https://app.example.com" }],
    ["no Origin (a script, not a browser)", {}],
  ])("lets a write from %s through", (_, headers) => {
    expect(run("POST", headers).passed).toBe(true);
  });

  test.each(["GET", "HEAD", "OPTIONS"])("lets a %s from another site through", (method) => {
    expect(run(method, { origin: "https://evil.example" }).passed).toBe(true);
  });
});
