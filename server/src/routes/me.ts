import { Router } from "express";
import { requireAuth } from "../middleware/require-auth";

export const meRouter = Router();

// GET /api/me: returns the logged-in user (401 when logged out).
meRouter.get("/", requireAuth, (_req, res) => {
  res.json({ user: res.locals.user });
});
