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
    .max(128, { error: "Password must be at most 128 characters." })
    .refine((value) => value.trim() !== "", { error: "Password can't be only spaces." }),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

// Keep in sync with updateUserSchema in client/src/lib/users.ts.
// The role is not editable. An empty or missing password means "keep the current password".
export const updateUserSchema = z.object({
  name: createUserSchema.shape.name,
  email: createUserSchema.shape.email,
  password: z.preprocess(
    (value) => (value === "" ? undefined : value),
    createUserSchema.shape.password.optional(),
  ),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const userIdParamsSchema = z.object({ id: z.string().min(1) });
