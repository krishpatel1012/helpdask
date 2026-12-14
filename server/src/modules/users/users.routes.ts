import { Router } from "express";
import { requireAdmin } from "../../middleware/require-admin";
import { requireAuth } from "../../middleware/require-auth";
import type { z } from "zod";
import { createUserSchema, updateUserSchema, userIdParamsSchema } from "./users.schema";
import {
  CannotDeleteAdminError,
  createUser,
  deleteUser,
  EmailTakenError,
  listUsers,
  updateUser,
  UserNotFoundError,
} from "./users.service";

// Mounted at /api/users. Admin only.
export const usersRouter = Router();

usersRouter.use(requireAuth, requireAdmin);

// GET /api/users: all admins and agents, oldest first.
usersRouter.get("/", async (_req, res) => {
  res.json({ users: await listUsers() });
});

// POST /api/users: create an agent account.
usersRouter.post("/", async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(invalidInput(parsed.error));
    return;
  }

  try {
    res.status(201).json({ user: await createUser(parsed.data, req.headers) });
  } catch (error) {
    if (error instanceof EmailTakenError) {
      res.status(409).json({ error: error.message });
      return;
    }
    throw error;
  }
});

// PATCH /api/users/:id: change name and email (not the role); a non-empty password also
// sets a new password and logs that user out.
usersRouter.patch("/:id", async (req, res) => {
  const params = userIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(invalidInput(parsed.error));
    return;
  }

  try {
    const user = await updateUser(params.data.id, parsed.data, res.locals.user.id, req.headers);
    res.json({ user });
  } catch (error) {
    if (error instanceof UserNotFoundError) {
      res.status(404).json({ error: error.message });
    } else if (error instanceof EmailTakenError) {
      res.status(409).json({ error: error.message });
    } else {
      throw error;
    }
  }
});

// DELETE /api/users/:id: soft-delete an agent and log them out. Admins can't be deleted.
usersRouter.delete("/:id", async (req, res) => {
  const params = userIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "User not found." });
    return;
  }

  try {
    await deleteUser(params.data.id);
    res.status(204).end();
  } catch (error) {
    if (error instanceof UserNotFoundError) {
      res.status(404).json({ error: error.message });
    } else if (error instanceof CannotDeleteAdminError) {
      res.status(400).json({ error: error.message });
    } else {
      throw error;
    }
  }
});

// 400 body: one message per invalid field.
function invalidInput(error: z.ZodError) {
  const fields = Object.fromEntries(
    error.issues.map((issue) => [String(issue.path[0]), issue.message]),
  );
  return { error: "Invalid input", fields };
}
