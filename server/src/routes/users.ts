import { Router } from "express";
import { prisma } from "../lib/db";
import { requireAdmin } from "../middleware/require-admin";
import { requireAuth } from "../middleware/require-auth";

export const usersRouter = Router();

usersRouter.use(requireAuth, requireAdmin);

// GET /api/users: all admins and agents, oldest first (admin only).
// The explicit select keeps passwords, sessions and accounts out of the response.
usersRouter.get("/", async (_req, res) => {
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, banned: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  res.json({ users });
});
