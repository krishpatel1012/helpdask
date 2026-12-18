import { queryOptions } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { api } from "./api";
import { formatDuration } from "./dashboard";

// Keep in sync with NotificationType in server/prisma/schema.prisma.
export const NotificationType = {
  TicketAssigned: "TicketAssigned",
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

// One notification from GET /api/notifications (see notifications.service.ts).
export type Notification = {
  id: number;
  type: NotificationType;
  createdAt: string;
  // null = unread.
  readAt: string | null;
  ticket: { id: number; subject: string };
  // Who caused it, e.g. assigned the ticket; null only if that user row was really deleted.
  actor: { id: string; name: string } | null;
};

export type NotificationList = { notifications: Notification[]; unreadCount: number };

// How often the bell asks for new notifications (TanStack Query also asks when the tab gets
// focus again; it doesn't poll while the tab is in the background).
export const NOTIFICATION_POLL_MS = 30_000;

export async function fetchNotifications(signal?: AbortSignal) {
  const { data } = await api.get<NotificationList>("/notifications", { signal });
  return data;
}

// The HTTP status of a failed request, if the server answered.
export function httpStatus(error: unknown) {
  return isAxiosError(error) ? error.response?.status : undefined;
}

// Use with useQuery. Not under ["tickets"]: a ticket change doesn't change your notifications.
// Stops polling once the session has ended (401): asking again won't help.
export const notificationsQuery = queryOptions({
  queryKey: ["notifications"],
  queryFn: ({ signal }) => fetchNotifications(signal),
  refetchInterval: (query) =>
    httpStatus(query.state.error) === 401 ? false : NOTIFICATION_POLL_MS,
});

export async function markNotificationRead(id: number) {
  await api.post(`/notifications/${id}/read`);
}

export async function markAllNotificationsRead() {
  await api.post("/notifications/read-all");
}

// How long ago `iso` was: "just now", "5m ago", "3h 20m ago", "2d 4h ago".
export function timeAgo(iso: string, now = Date.now()) {
  const seconds = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  return seconds < 60 ? "just now" : `${formatDuration(seconds)} ago`;
}
