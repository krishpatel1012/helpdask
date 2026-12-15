import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import {
  type Assignee,
  TicketCategory,
  type TicketDetail,
  type TicketReply,
  TicketStatus,
  ticketQuery,
} from "../lib/tickets";
import { renderWithQueryClient } from "../test/render";
import { ReplyForm, TicketReplies } from "./TicketReplies";

const asha: Assignee = { id: "user-asha", name: "Asha Agent" };
const ben: Assignee = { id: "user-ben", name: "Ben Agent" };

function reply(id: number, body: string, author: Assignee | null = asha): TicketReply {
  return { id, body, author, createdAt: `2026-12-15T1${id}:00:00.000Z` };
}

const ticket: TicketDetail = {
  id: 7,
  subject: "Refund for my course",
  studentEmail: "riya@example.com",
  studentName: "Riya Shah",
  status: TicketStatus.Open,
  category: TicketCategory.RefundRequest,
  createdAt: "2026-12-14T11:30:00.000Z",
  updatedAt: "2026-12-15T09:45:00.000Z",
  body: "I would like a refund.",
  assignedTo: null,
  replies: [],
};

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

describe("TicketReplies", () => {
  it("says there are no replies yet", () => {
    render(<TicketReplies replies={[]} />);

    const thread = screen.getByRole("region", { name: "Replies (0)" });
    expect(within(thread).getByText("No replies yet.")).toBeInTheDocument();
    expect(within(thread).queryByRole("list")).not.toBeInTheDocument();
  });

  it("lists the replies in the order given (oldest first), with the count in the heading", () => {
    render(
      <TicketReplies
        replies={[reply(1, "First answer"), reply(2, "Second answer", ben), reply(3, "Third")]}
      />,
    );

    const thread = screen.getByRole("region", { name: "Replies (3)" });
    const items = within(thread).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("First answer"),
      expect.stringContaining("Second answer"),
      expect.stringContaining("Third"),
    ]);
    expect(screen.queryByText("No replies yet.")).not.toBeInTheDocument();
  });

  it("shows each reply's author and time", () => {
    const first = reply(1, "Hello", ben);
    render(<TicketReplies replies={[first]} />);

    const item = screen.getByRole("listitem");
    expect(within(item).getByText("Ben Agent")).toBeInTheDocument();
    const time = within(item).getByText(new Date(first.createdAt).toLocaleString());
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("dateTime", first.createdAt);
  });

  it('shows "Deleted user" when the author is gone', () => {
    render(<TicketReplies replies={[reply(1, "Old answer", null)]} />);

    expect(screen.getByText("Deleted user")).toBeInTheDocument();
  });

  it("shows the body as text, keeping line breaks and never rendering HTML", () => {
    render(<TicketReplies replies={[reply(1, "Line one\nLine two\n<b>not html</b>")]} />);

    const body = screen.getByText(/Line one/);
    expect(body.textContent).toBe("Line one\nLine two\n<b>not html</b>");
    expect(body).toHaveClass("whitespace-pre-wrap");
    expect(body.querySelector("b")).toBeNull();
  });
});

describe("ReplyForm", () => {
  const replyBox = () => screen.getByRole("textbox", { name: "Your reply" });
  const sendButton = () => screen.getByRole("button", { name: "Send reply" });

  function type(text: string) {
    fireEvent.change(replyBox(), { target: { value: text } });
  }

  // Renders the form with a QueryClient the test can inspect.
  function renderForm() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ReplyForm ticketId={7} />
      </QueryClientProvider>,
    );
    return queryClient;
  }

  it("starts with an empty, labelled reply box and one Send reply button", () => {
    renderWithQueryClient(<ReplyForm ticketId={7} />);

    expect(replyBox()).toHaveValue("");
    expect(replyBox()).not.toHaveAttribute("aria-invalid", "true");
    expect(screen.getAllByRole("button")).toEqual([sendButton()]);
    expect(sendButton()).toBeEnabled();
  });

  it("does not show an error when the empty box loses focus", () => {
    renderWithQueryClient(<ReplyForm ticketId={7} />);

    fireEvent.focus(replyBox());
    fireEvent.blur(replyBox());

    expect(screen.queryByText("Write a reply.")).not.toBeInTheDocument();
  });

  it.each([
    ["empty", ""],
    ["only spaces and new lines", "  \n  "],
  ])("asks for a reply instead of sending one that is %s", async (_case, text) => {
    const post = vi.spyOn(api, "post");
    renderWithQueryClient(<ReplyForm ticketId={7} />);

    type(text);
    fireEvent.click(sendButton());

    expect(await screen.findByText("Write a reply.")).toBeInTheDocument();
    expect(replyBox()).toHaveAttribute("aria-invalid", "true");
    expect(replyBox()).toHaveAttribute("aria-describedby", "reply-body-error");
    expect(post).not.toHaveBeenCalled();
  });

  it("rejects a reply over 10,000 characters without sending it", async () => {
    const post = vi.spyOn(api, "post");
    renderWithQueryClient(<ReplyForm ticketId={7} />);

    type("x".repeat(10_001));
    fireEvent.click(sendButton());

    expect(
      await screen.findByText("Reply must be at most 10,000 characters."),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("clears the error as soon as a reply is typed", async () => {
    renderWithQueryClient(<ReplyForm ticketId={7} />);
    fireEvent.click(sendButton());
    await screen.findByText("Write a reply.");

    type("Thanks");

    await waitFor(() => expect(screen.queryByText("Write a reply.")).not.toBeInTheDocument());
  });

  it("sends the trimmed reply to POST /api/tickets/:id/replies", async () => {
    const post = vi
      .spyOn(api, "post")
      .mockResolvedValue({ data: { ticket } } as AxiosResponse);
    renderWithQueryClient(<ReplyForm ticketId={7} />);

    type("  We have refunded you.\n  ");
    fireEvent.click(sendButton());

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith("/tickets/7/replies", { body: "We have refunded you." }),
    );
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('disables the button and shows "Sending..." while the reply is being sent', async () => {
    vi.spyOn(api, "post").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<ReplyForm ticketId={7} />);

    type("Please wait.");
    fireEvent.click(sendButton());

    const sending = await screen.findByRole("button", { name: "Sending..." });
    expect(sending).toBeDisabled();
  });

  it("after sending: clears the box, stores the ticket and refreshes the ticket queries", async () => {
    const updated = { ...ticket, replies: [reply(1, "Done.")] };
    vi.spyOn(api, "post").mockResolvedValue({ data: { ticket: updated } } as AxiosResponse);
    const queryClient = renderForm();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    type("Done.");
    fireEvent.click(sendButton());

    await waitFor(() => expect(replyBox()).toHaveValue(""));
    expect(queryClient.getQueryData(ticketQuery("7").queryKey)).toEqual(updated);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["tickets"] });
    expect(sendButton()).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an error and keeps the text when sending fails, then can send again", async () => {
    const post = vi
      .spyOn(api, "post")
      .mockRejectedValueOnce(httpError(500))
      .mockResolvedValueOnce({ data: { ticket } } as AxiosResponse);
    renderWithQueryClient(<ReplyForm ticketId={7} />);

    type("Please wait.");
    fireEvent.click(sendButton());

    expect(
      await screen.findByText("Could not send the reply. Please try again."),
    ).toBeInTheDocument();
    expect(replyBox()).toHaveValue("Please wait.");
    expect(sendButton()).toBeEnabled();

    fireEvent.click(sendButton());

    await waitFor(() => expect(replyBox()).toHaveValue(""));
    expect(
      screen.queryByText("Could not send the reply. Please try again."),
    ).not.toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("posts to the ticket it was given", async () => {
    const post = vi
      .spyOn(api, "post")
      .mockResolvedValue({ data: { ticket } } as AxiosResponse);
    renderWithQueryClient(<ReplyForm ticketId={42} />);

    type("Hi");
    fireEvent.click(sendButton());

    await waitFor(() => expect(post).toHaveBeenCalledWith("/tickets/42/replies", { body: "Hi" }));
  });
});
