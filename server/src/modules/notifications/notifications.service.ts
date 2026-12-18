import { prisma } from "../../lib/db";
import type { Prisma } from "../../generated/prisma/client";
import { NotificationType } from "../../generated/prisma/enums";

// How many notifications the bell lists (newest first). The unread count covers all of them.
export const NOTIFICATION_LIST_SIZE = 20;

// The only notification fields sent to clients.
const notificationSelect = {
  id: true,
  type: true,
  createdAt: true,
  readAt: true,
  ticket: { select: { id: true, subject: true } },
  actor: { select: { id: true, name: true } },
} as const satisfies Prisma.NotificationSelect;

// Rule: only a ticket's current assignee holds a TicketAssigned notification for it. Call this
// in the same transaction whenever the assignee changes (reassigned, unassigned, taken by the AI),
// before notifying the new assignee, so the bell never points anyone to a ticket that isn't
// theirs any more (read or not).
export function clearAssignmentNotifications(
  client: Pick<Prisma.TransactionClient, "notification">,
  ticketId: number,
) {
  return client.notification.deleteMany({
    where: { ticketId, type: NotificationType.TicketAssigned },
  });
}

export class NotificationNotFoundError extends Error {
  constructor() {
    super("Notification not found.");
  }
}

// The user's newest notifications and how many of all of theirs are unread.
export async function listNotifications(userId: string) {
  const [notifications, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where: { userId },
      select: notificationSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: NOTIFICATION_LIST_SIZE,
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { notifications, unreadCount };
}

// Marks one of the user's notifications as read; one already read keeps its first readAt.
// Throws NotificationNotFoundError when the user has no notification with this id (someone
// else's counts as not found).
export async function markNotificationRead(userId: string, id: number) {
  const notification = await prisma.notification.findFirst({
    where: { id, userId },
    select: { readAt: true },
  });
  if (!notification) throw new NotificationNotFoundError();
  if (notification.readAt) return;
  await prisma.notification.updateMany({
    where: { id, userId, readAt: null },
    data: { readAt: new Date() },
  });
}

// Marks all of the user's unread notifications as read.
export async function markAllNotificationsRead(userId: string) {
  await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
}
