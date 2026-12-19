import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CircleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { authClient } from "../lib/auth-client";
import {
  httpStatus,
  markAllNotificationsRead,
  markNotificationRead,
  type Notification,
  type NotificationList,
  notificationsQuery,
  timeAgo,
} from "../lib/notifications";

// How often the "5m ago" times are updated while the list is open.
const CLOCK_TICK_MS = 30_000;

// The bell in the sidebar: how many notifications are unread, and the newest ones in a popover.
// `className` styles the button for the ink sidebar.
export function NotificationBell({ className }: { className?: string }) {
  const { data, isPending, isError, error } = useQuery(notificationsQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { refetch: refetchSession } = authClient.useSession();
  const [open, setOpen] = useState(false);
  const sessionEnded = httpStatus(error) === 401;
  // After the session has ended the last list is out of date: don't show its count.
  const unread = sessionEnded ? 0 : (data?.unreadCount ?? 0);

  // Any change to your notifications means a ticket was assigned to you or taken away from you:
  // refresh the ticket data too (the My tickets count). Not on the first load.
  const signature = data && `${data.unreadCount}|${data.notifications.map((n) => n.id).join(",")}`;
  const lastSignature = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (signature === undefined) return;
    if (lastSignature.current !== undefined && signature !== lastSignature.current) {
      void queryClient.invalidateQueries({ queryKey: ["tickets"] });
    }
    lastSignature.current = signature;
  }, [signature, queryClient]);

  // The session ended (expired, or signed out in another tab): check it, so RequireAuth sends
  // the user to the login page, and drop the cached data so the next user can't see it.
  const handledSessionEnd = useRef(false);
  useEffect(() => {
    if (!sessionEnded || handledSessionEnd.current) return;
    handledSessionEnd.current = true;
    void refetchSession().then(() => queryClient.clear());
  }, [sessionEnded, refetchSession, queryClient]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });
  const markRead = useMutation({ mutationFn: markNotificationRead, onSettled: refresh });
  const markAll = useMutation({ mutationFn: markAllNotificationsRead, onSettled: refresh });

  function changeOpen(next: boolean) {
    // Start without an old error message each time the list opens.
    if (next) {
      markRead.reset();
      markAll.reset();
    }
    setOpen(next);
  }

  async function openNotification(notification: Notification) {
    markAll.reset();
    if (!notification.readAt) {
      try {
        await markRead.mutateAsync(notification.id);
      } catch (failure) {
        // 404: it was removed meanwhile (the ticket was reassigned); the ticket still opens.
        // Any other failure stays here with a message.
        if (httpStatus(failure) !== 404) return;
      }
    }
    setOpen(false);
    navigate(`/tickets/${notification.ticket.id}`);
  }

  const markReadFailed = markRead.isError && httpStatus(markRead.error) !== 404;

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            className={`relative ${className ?? ""}`}
            aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
          />
        }
      >
        <Bell aria-hidden />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute -top-1.5 -right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-status-open px-1 text-[10px] font-bold text-sidebar tabular-nums"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 gap-1 p-0">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <PopoverTitle className="font-extrabold tracking-tight">Notifications</PopoverTitle>
          <Button
            variant="ghost"
            size="xs"
            disabled={unread === 0 || markAll.isPending}
            onClick={() => {
              markRead.reset();
              markAll.mutate();
            }}
          >
            Mark all as read
          </Button>
        </div>
        {(markReadFailed || markAll.isError) && (
          <div className="px-2 pt-1">
            <Alert variant="destructive">
              <CircleAlert />
              <AlertDescription>
                {markAll.isError
                  ? "Could not mark them as read. Please try again."
                  : "Could not mark it as read. Please try again."}
              </AlertDescription>
            </Alert>
          </div>
        )}
        {isPending ? (
          <ul role="status" aria-label="Loading notifications" className="grid gap-1 p-2">
            {[0, 1, 2].map((row) => (
              <li key={row} className="grid gap-1.5 px-2 py-2">
                <Skeleton className="h-4 w-11/12" />
                <Skeleton className="h-3 w-16" />
              </li>
            ))}
          </ul>
        ) : isError && (!data || sessionEnded) ? (
          // After a failed refresh the list already loaded stays; the next one may work.
          <div className="p-2">
            <Alert variant="destructive">
              <CircleAlert />
              <AlertDescription>Could not load notifications. Please try again.</AlertDescription>
            </Alert>
          </div>
        ) : data.notifications.length === 0 ? (
          <p className="px-3 py-6 text-center text-muted-foreground">No notifications</p>
        ) : (
          <NotificationRows
            notifications={data.notifications}
            disabled={markRead.isPending}
            onOpen={openNotification}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

// The current time, updated every `tickMs` while the component is shown.
function useNow(tickMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(timer);
  }, [tickMs]);
  return now;
}

// Only mounted while the popover is open, so the clock only ticks then.
function NotificationRows({
  notifications,
  disabled,
  onOpen,
}: {
  notifications: NotificationList["notifications"];
  disabled: boolean;
  onOpen: (notification: Notification) => void;
}) {
  const now = useNow(CLOCK_TICK_MS);
  return (
    <ul aria-label="Notifications" className="grid max-h-96 gap-0.5 overflow-y-auto p-1">
      {notifications.map((notification) => (
        <li key={notification.id}>
          <NotificationRow
            notification={notification}
            now={now}
            disabled={disabled}
            onOpen={() => onOpen(notification)}
          />
        </li>
      ))}
    </ul>
  );
}

function NotificationRow({
  notification,
  now,
  disabled,
  onOpen,
}: {
  notification: Notification;
  now: number;
  disabled: boolean;
  onOpen: () => void;
}) {
  const unread = !notification.readAt;
  const { ticket, actor } = notification;
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={disabled}
      title={ticket.subject}
      className="flex w-full items-start gap-2.5 rounded-md px-2 py-2 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:opacity-60"
    >
      <span
        aria-hidden
        className={`mt-1.5 size-2 shrink-0 rounded-full ${unread ? "bg-primary" : "bg-transparent"}`}
      />
      <span className="min-w-0 flex-1">
        {/* Two lines at most: a long subject doesn't push the others out of view. */}
        <span className={`line-clamp-2 break-words ${unread ? "" : "text-muted-foreground"}`}>
          <span className="font-semibold">{actor?.name ?? "Someone"}</span> assigned you{" "}
          <span className="font-semibold">
            #{ticket.id} {ticket.subject}
          </span>
          {unread && <span className="sr-only"> (unread)</span>}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {timeAgo(notification.createdAt, now)}
        </span>
      </span>
    </button>
  );
}
