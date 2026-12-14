import { Router } from "express";
import { requireAdmin } from "../../middleware/require-admin";
import { requireAuth } from "../../middleware/require-auth";
import { createUserSchema } from "./users.schema";
import { createUser, EmailTakenError, listUsers } from "./users.service";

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
    const fields = Object.fromEntries(
      parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
    );
    res.status(400).json({ error: "Invalid input", fields });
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
