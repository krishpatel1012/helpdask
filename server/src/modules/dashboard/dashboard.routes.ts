import { Router } from "express";
import { invalidInput } from "../../lib/validation";
import { requireAuth } from "../../middleware/require-auth";
import { dashboardQuerySchema } from "./dashboard.schema";
import { getDashboardStats } from "./dashboard.service";

// Mounted at /api/dashboard. Admins and agents both see it.
export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

// GET /api/dashboard?timeZone=Asia/Kolkata: ticket numbers and tickets per day for the home
// page (see getDashboardStats).
dashboardRouter.get("/", async (req, res) => {
  const parsed = dashboardQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json(invalidInput(parsed.error));
    return;
  }
  res.json(await getDashboardStats(parsed.data, res.locals.user.id));
});
