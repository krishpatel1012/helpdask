import type { z } from "zod";

// 400 body for a failed Zod parse: one message per invalid field.
export function invalidInput(error: z.ZodError) {
  const fields = Object.fromEntries(
    error.issues.map((issue) => [String(issue.path[0]), issue.message]),
  );
  return { error: "Invalid input", fields };
}
