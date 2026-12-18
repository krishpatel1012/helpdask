import { describe, expect, test } from "bun:test";
import { notificationIdParamsSchema } from "./notifications.schema";

describe("notificationIdParamsSchema", () => {
  test("turns a numeric id into a number", () => {
    expect(notificationIdParamsSchema.parse({ id: "12" })).toEqual({ id: 12 });
  });

  test.each(["0", "-1", "1.5", "abc", "", "2147483648"])("rejects %p", (id) => {
    expect(notificationIdParamsSchema.safeParse({ id }).success).toBe(false);
  });
});
