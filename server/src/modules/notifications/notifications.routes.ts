import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth";
import { notificationIdParamsSchema } from "./notifications.schema";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NotificationNotFoundError,
} from "./notifications.service";

// Mounted at /api/notifications. Every admin and agent sees only their own.
export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

// GET /api/notifications: { notifications (newest 20), unreadCount }.
notificationsRouter.get("/", async (_req, res) => {
  res.json(await listNotifications(res.locals.user.id));
});

// POST /api/notifications/read-all: marks all of the user's notifications as read (204).
// Before /:id/read for clarity (the paths don't overlap).
notificationsRouter.post("/read-all", async (_req, res) => {
  await markAllNotificationsRead(res.locals.user.id);
  res.status(204).end();
});

// POST /api/notifications/:id/read: marks one of the user's notifications as read (204).
// An invalid id or someone else's notification is 404.
notificationsRouter.post("/:id/read", async (req, res) => {
  const params = notificationIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(404).json({ error: "Notification not found." });
    return;
  }

  try {
    await markNotificationRead(res.locals.user.id, params.data.id);
    res.status(204).end();
  } catch (error) {
    if (error instanceof NotificationNotFoundError) {
      res.status(404).json({ error: error.message });
      return;
    }
    throw error;
  }
});
