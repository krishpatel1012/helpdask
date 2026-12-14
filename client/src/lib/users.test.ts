import { describe, expect, it } from "vitest";
import { createUserSchema, updateUserSchema } from "./users";

const valid = { name: "Dana Agent", email: "dana@example.com", password: "secret-password" };

// The message for each invalid field, e.g. { name: "Name must be ..." }.
function errorsFor(values: Record<string, unknown>) {
  const result = createUserSchema.safeParse(values);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]));
}

describe("createUserSchema", () => {
  it("accepts a valid user", () => {
    expect(createUserSchema.safeParse(valid)).toEqual({ success: true, data: valid });
  });

  describe("name", () => {
    it.each(["", "Al", "  Al  "])("rejects %j (shorter than 3 characters)", (name) => {
      expect(errorsFor({ ...valid, name })).toEqual({
        name: "Name must be at least 3 characters.",
      });
    });

    it("accepts exactly 3 characters", () => {
      expect(errorsFor({ ...valid, name: "Bob" })).toEqual({});
    });

    it("trims spaces around the name", () => {
      expect(createUserSchema.parse({ ...valid, name: "  Bob Smith  " }).name).toBe("Bob Smith");
    });
  });

  describe("email", () => {
    it("requires an email", () => {
      expect(errorsFor({ ...valid, email: "" })).toEqual({ email: "Email is required." });
    });

    it.each(["dana", "dana@", "@example.com", "dana@example", "dana example@x.com"])(
      "rejects %j",
      (email) => {
        expect(errorsFor({ ...valid, email })).toEqual({ email: "Enter a valid email address." });
      },
    );

    it("trims spaces around the email", () => {
      expect(createUserSchema.parse({ ...valid, email: "  dana@example.com " }).email).toBe(
        "dana@example.com",
      );
    });
  });

  describe("password", () => {
    it("rejects fewer than 8 characters", () => {
      expect(errorsFor({ ...valid, password: "1234567" })).toEqual({
        password: "Password must be at least 8 characters.",
      });
    });

    it("accepts 8 and 128 characters", () => {
      expect(errorsFor({ ...valid, password: "x".repeat(8) })).toEqual({});
      expect(errorsFor({ ...valid, password: "x".repeat(128) })).toEqual({});
    });

    it("rejects more than 128 characters", () => {
      expect(errorsFor({ ...valid, password: "x".repeat(129) })).toEqual({
        password: "Password must be at most 128 characters.",
      });
    });

    it("keeps spaces in the password", () => {
      expect(createUserSchema.parse({ ...valid, password: " secret pw " }).password).toBe(
        " secret pw ",
      );
    });
  });

  it("reports every invalid field at once", () => {
    expect(errorsFor({ name: "Al", email: "bad", password: "short" })).toEqual({
      name: "Name must be at least 3 characters.",
      email: "Enter a valid email address.",
      password: "Password must be at least 8 characters.",
    });
  });
});

describe("updateUserSchema", () => {
  const edit = { name: "Bob Agent", email: "bob@example.com", password: "" };

  function editErrors(values: Record<string, unknown>) {
    const result = updateUserSchema.safeParse(values);
    if (result.success) return {};
    return Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message]));
  }

  it("accepts an empty password (keep the current one)", () => {
    expect(editErrors(edit)).toEqual({});
  });

  it("rejects a new password shorter than 8 characters", () => {
    expect(editErrors({ ...edit, password: "1234567" })).toEqual({
      password: "Password must be at least 8 characters.",
    });
  });

  it("accepts a new password of 8 to 128 characters", () => {
    expect(editErrors({ ...edit, password: "x".repeat(8) })).toEqual({});
    expect(editErrors({ ...edit, password: "x".repeat(128) })).toEqual({});
  });

  it("rejects a new password longer than 128 characters", () => {
    expect(editErrors({ ...edit, password: "x".repeat(129) })).toEqual({
      password: "Password must be at most 128 characters.",
    });
  });

  it("drops a role, which cannot be edited", () => {
    expect(updateUserSchema.parse({ ...edit, role: "admin" })).toEqual(edit);
  });

  it("uses the same name and email rules as the create form", () => {
    expect(editErrors({ ...edit, name: "Al", email: "bad" })).toEqual({
      name: "Name must be at least 3 characters.",
      email: "Enter a valid email address.",
    });
  });
});
