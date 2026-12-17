import type { z } from "zod";

// 400 body for a failed Zod parse: one message per invalid field. A problem with the whole body
// (not a JSON object, or no JSON at all) is reported under "body".
export function invalidInput(error: z.ZodError) {
  const fields = Object.fromEntries(
    error.issues.map((issue) => [issue.path.length ? String(issue.path[0]) : "body", issue.message]),
  );
  return { error: "Invalid input", fields };
}
