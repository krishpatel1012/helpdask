import { z } from "zod";

// Keep in sync with createUserSchema in client/src/lib/users.ts.
export const createUserSchema = z.object({
  name: z.string().trim().min(3, { error: "Name must be at least 3 characters." }).max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Enter a valid email address." })),
  password: z
    .string()
    .min(8, { error: "Password must be at least 8 characters." })
    .max(128, { error: "Password must be at most 128 characters." }),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
