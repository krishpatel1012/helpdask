import { describe, expect, test } from "bun:test";
import { listTicketsQuerySchema } from "./tickets.schema";

describe("listTicketsQuerySchema: assignee", () => {
  const assignee = (value: string) => listTicketsQuerySchema.parse({ assignee: value }).assignee;

  test("takes none or a user id; blank means no filter", () => {
    expect(assignee("none")).toBe("none");
    expect(assignee(" u-asha ")).toBe("u-asha");
    expect(assignee("  ")).toBeUndefined();
    expect(listTicketsQuerySchema.parse({}).assignee).toBeUndefined();
  });

  test("rejects an id over 100 characters", () => {
    const result = listTicketsQuerySchema.safeParse({ assignee: "x".repeat(101) });
    expect(result.error?.issues[0]?.message).toBe("Unknown assignee.");
  });
});

// PostgreSQL fails on a NUL character (%00 in a URL), which would be a 500.
test.each(["subject", "sender", "assignee"])("%s: a NUL character is invalid input", (field) => {
  expect(listTicketsQuerySchema.safeParse({ [field]: "a\0b" }).success).toBe(false);
});
