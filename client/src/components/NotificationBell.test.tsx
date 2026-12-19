import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { type Notification, type NotificationList, NotificationType } from "../lib/notifications";
import { renderWithQueryClient } from "../test/render";
import { NotificationBell } from "./NotificationBell";

// The bell asks Better Auth to check the session when the API says 401.
const refetchSession = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../lib/auth-client", () => ({
  authClient: { useSession: () => ({ refetch: refetchSession }) },
}));

function httpError(status: number) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError("Request failed", String(status), config, null, {
    status,
    statusText: "",
    headers: {},
    config,
    data: {},
  });
}

afterEach(() => {
  vi.useRealTimers();
  refetchSession.mockClear();
});

const unread: Notification = {
  id: 3,
  type: NotificationType.TicketAssigned,
  createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
  readAt: null,
  ticket: { id: 12, subject: "Refund for course" },
  actor: { id: "u1", name: "Dana" },
};

const read: Notification = {
  ...unread,
  id: 2,
  readAt: "2026-12-17T10:00:00.000Z",
  ticket: { id: 8, subject: "Cannot log in" },
};

function mockNotifications(notifications: Notification[], unreadCount: number) {
  return vi
    .spyOn(api, "get")
    .mockResolvedValue({ data: { notifications, unreadCount } } as AxiosResponse<NotificationList>);
}

function renderBell() {
  return renderWithQueryClient(
    <Routes>
      <Route path="/" element={<NotificationBell />} />
      <Route path="/tickets/:id" element={<p>Ticket page</p>} />
    </Routes>,
    { route: "/" },
  );
}

async function openBell(name: string | RegExp = /Notifications/) {
  fireEvent.click(await screen.findByRole("button", { name }));
}

describe("NotificationBell", () => {
  it("shows how many notifications are unread", async () => {
    const get = mockNotifications([unread, read], 1);
    renderBell();

    expect(await screen.findByRole("button", { name: "Notifications, 1 unread" })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/notifications", { signal: expect.any(AbortSignal) });
  });

  it("has no count when everything is read", async () => {
    mockNotifications([read], 0);
    renderBell();

    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(await screen.findByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("lists who assigned which ticket, newest first, marking the unread ones", async () => {
    mockNotifications([unread, read], 1);
    renderBell();
    await openBell("Notifications, 1 unread");

    const items = within(await screen.findByRole("list", { name: "Notifications" })).getAllByRole(
      "button",
    );
    expect(items[0]).toHaveTextContent("Dana assigned you #12 Refund for course (unread)");
    expect(items[0]).toHaveTextContent("5m ago");
    expect(items[1]).toHaveTextContent("Dana assigned you #8 Cannot log in");
    expect(items[1]).not.toHaveTextContent("(unread)");
  });

  it("says so when there are none, with Mark all as read disabled", async () => {
    mockNotifications([], 0);
    renderBell();
    await openBell("Notifications");

    expect(await screen.findByText("No notifications")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
  });

  it("shows a placeholder while loading", async () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    renderBell();
    await openBell();

    expect(await screen.findByRole("status", { name: "Loading notifications" })).toBeInTheDocument();
  });

  it("shows an error when they can't be loaded", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Network Error"));
    renderBell();
    await openBell();

    expect(
      await screen.findByText("Could not load notifications. Please try again."),
    ).toBeInTheDocument();
  });

  it("keeps the list when a later refresh fails", async () => {
    const get = mockNotifications([unread], 1);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <NotificationBell />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await openBell("Notifications, 1 unread");
    await screen.findByRole("button", { name: /#12 Refund for course/ });

    get.mockRejectedValue(httpError(500));
    await act(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }));

    await waitFor(() =>
      expect(queryClient.getQueryState(["notifications"])?.status).toBe("error"),
    );
    expect(screen.getByRole("button", { name: /#12 Refund for course/ })).toBeInTheDocument();
    expect(screen.queryByText(/Could not load notifications/)).not.toBeInTheDocument();
  });

  it("drops the message about one notification when Mark all as read works", async () => {
    mockNotifications([unread], 1);
    const post = vi.spyOn(api, "post").mockRejectedValueOnce(httpError(500));
    renderBell();
    await openBell("Notifications, 1 unread");
    fireEvent.click(await screen.findByRole("button", { name: /#12 Refund for course/ }));
    await screen.findByText("Could not mark it as read. Please try again.");

    post.mockResolvedValue({ data: "" } as AxiosResponse);
    fireEvent.click(screen.getByRole("button", { name: "Mark all as read" }));

    await waitFor(() => expect(post).toHaveBeenLastCalledWith("/notifications/read-all"));
    await waitFor(() => expect(screen.queryByText(/Could not mark/)).not.toBeInTheDocument());
  });

  it("marks a notification read and opens its ticket when clicked", async () => {
    mockNotifications([unread], 1);
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: "" } as AxiosResponse);
    renderBell();
    await openBell("Notifications, 1 unread");

    fireEvent.click(await screen.findByRole("button", { name: /#12 Refund for course/ }));

    expect(await screen.findByText("Ticket page")).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith("/notifications/3/read");
  });

  it("stays open with a message when it can't be marked as read", async () => {
    mockNotifications([unread], 1);
    vi.spyOn(api, "post").mockRejectedValue(httpError(500));
    renderBell();
    await openBell("Notifications, 1 unread");

    fireEvent.click(await screen.findByRole("button", { name: /#12 Refund for course/ }));

    expect(await screen.findByText("Could not mark it as read. Please try again.")).toBeInTheDocument();
    expect(screen.queryByText("Ticket page")).not.toBeInTheDocument();
  });

  it("still opens the ticket when the notification was removed meanwhile (404)", async () => {
    mockNotifications([unread], 1);
    vi.spyOn(api, "post").mockRejectedValue(httpError(404));
    renderBell();
    await openBell("Notifications, 1 unread");

    fireEvent.click(await screen.findByRole("button", { name: /#12 Refund for course/ }));

    expect(await screen.findByText("Ticket page")).toBeInTheDocument();
  });

  it("shows a message when Mark all as read fails", async () => {
    mockNotifications([unread], 1);
    vi.spyOn(api, "post").mockRejectedValue(httpError(500));
    renderBell();
    await openBell("Notifications, 1 unread");

    fireEvent.click(await screen.findByRole("button", { name: "Mark all as read" }));

    expect(
      await screen.findByText("Could not mark them as read. Please try again."),
    ).toBeInTheDocument();
  });

  it("keeps the full subject in a tooltip, since long ones are cut to two lines", async () => {
    mockNotifications([unread], 1);
    renderBell();
    await openBell("Notifications, 1 unread");

    expect(await screen.findByRole("button", { name: /#12 Refund for course/ })).toHaveAttribute(
      "title",
      "Refund for course",
    );
  });

  it("updates how long ago while the list stays open", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "Date"] });
    mockNotifications([{ ...unread, createdAt: new Date().toISOString() }], 1);
    renderBell();
    await openBell("Notifications, 1 unread");
    expect(await screen.findByText("just now")).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(5 * 60 * 1000);
    });

    expect(await screen.findByText("5m ago")).toBeInTheDocument();
  });

  it("when the session has ended: hides the count and checks the session", async () => {
    vi.spyOn(api, "get").mockRejectedValue(httpError(401));
    renderBell();

    await waitFor(() => expect(refetchSession).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("refreshes the ticket data when a notification arrives or goes away", async () => {
    let list: NotificationList = { notifications: [read], unreadCount: 0 };
    const get = vi.spyOn(api, "get").mockImplementation(async (url: string) =>
      url === "/notifications"
        ? ({ data: list } as AxiosResponse)
        : ({ data: { url } } as AxiosResponse),
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function TicketCounts() {
      useQuery({ queryKey: ["tickets", "dashboard"], queryFn: () => api.get("/dashboard") });
      return null;
    }
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <NotificationBell />
          <TicketCounts />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const dashboardCalls = () => get.mock.calls.filter(([url]) => url === "/dashboard").length;
    await screen.findByRole("button", { name: "Notifications" });
    await waitFor(() => expect(dashboardCalls()).toBe(1));

    // A ticket is assigned to me.
    list = { notifications: [unread, read], unreadCount: 1 };
    await act(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }));
    await waitFor(() => expect(dashboardCalls()).toBe(2));

    // It is reassigned to someone else: my notification goes away.
    list = { notifications: [read], unreadCount: 0 };
    await act(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }));
    await waitFor(() => expect(dashboardCalls()).toBe(3));
  });

  it("doesn't mark an already read notification again", async () => {
    mockNotifications([read], 0);
    const post = vi.spyOn(api, "post");
    renderBell();
    await openBell("Notifications");

    fireEvent.click(await screen.findByRole("button", { name: /#8 Cannot log in/ }));

    expect(await screen.findByText("Ticket page")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("marks all as read", async () => {
    const get = mockNotifications([unread], 1);
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: "" } as AxiosResponse);
    renderBell();
    await openBell("Notifications, 1 unread");

    fireEvent.click(await screen.findByRole("button", { name: "Mark all as read" }));

    await waitFor(() => expect(post).toHaveBeenCalledWith("/notifications/read-all"));
    // The list is fetched again afterwards.
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });
});
