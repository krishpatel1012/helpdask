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
  return { id, body, author, fromStudent: false, fromAi: false, createdAt: `2026-12-15T1${id}:00:00.000Z` };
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

function httpError(status: number, data: object = {}) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError("Request failed", String(status), config, null, {
    status,
    statusText: "",
    headers: {},
    config,
    data,
  });
}

describe("TicketReplies", () => {
  it("says there are no replies yet", () => {
    render(<TicketReplies student="Riya Shah" replies={[]} />);

    const thread = screen.getByRole("region", { name: "Replies (0)" });
    expect(within(thread).getByText("No replies yet.")).toBeInTheDocument();
    expect(within(thread).queryByRole("list")).not.toBeInTheDocument();
  });

  it("lists the replies in the order given (oldest first), with the count in the heading", () => {
    render(
      <TicketReplies
        student="Riya Shah"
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
    render(<TicketReplies student="Riya Shah" replies={[first]} />);

    const item = screen.getByRole("listitem");
    expect(within(item).getByText("Ben Agent")).toBeInTheDocument();
    const time = within(item).getByText(new Date(first.createdAt).toLocaleString());
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("dateTime", first.createdAt);
  });

  it('shows "Deleted user" when the author is gone', () => {
    render(<TicketReplies student="Riya Shah" replies={[reply(1, "Old answer", null)]} />);

    expect(screen.getByText("Deleted user")).toBeInTheDocument();
  });

  it("shows the student's messages under the student's name, marked Student", () => {
    render(
      <TicketReplies
        student="Riya Shah"
        replies={[
          { ...reply(1, "Can I get a refund?", null), fromStudent: true },
          reply(2, "Yes, we can refund you.", asha),
        ]}
      />,
    );

    const [fromStudent, fromAgent] = screen.getAllByRole("listitem");
    expect(within(fromStudent!).getByText("Riya Shah")).toBeInTheDocument();
    expect(within(fromStudent!).getByText("Student")).toBeInTheDocument();
    expect(within(fromStudent!).queryByText("Deleted user")).not.toBeInTheDocument();
    expect(within(fromAgent!).getByText("Asha Agent")).toBeInTheDocument();
    expect(within(fromAgent!).queryByText("Student")).not.toBeInTheDocument();
  });

  it("shows the automatic answer of auto-resolve as Learnwell Support, marked Automatic", () => {
    render(
      <TicketReplies
        student="Riya Shah"
        replies={[{ ...reply(1, "Select Forgot password.", null), fromAi: true }]}
      />,
    );

    const item = screen.getByRole("listitem");
    expect(within(item).getByText("Learnwell Support")).toBeInTheDocument();
    expect(within(item).getByText("Automatic")).toBeInTheDocument();
    expect(within(item).queryByText("Deleted user")).not.toBeInTheDocument();
  });

  it("shows the body as text, keeping line breaks and never rendering HTML", () => {
    render(<TicketReplies student="Riya Shah" replies={[reply(1, "Line one\nLine two\n<b>not html</b>")]} />);

    const body = screen.getByText(/Line one/);
    expect(body.textContent).toBe("Line one\nLine two\n<b>not html</b>");
    expect(body).toHaveClass("whitespace-pre-wrap");
    expect(body.querySelector("b")).toBeNull();
  });
});

describe("ReplyForm", () => {
  const replyBox = () => screen.getByRole("textbox", { name: "Your reply" });
  const sendButton = () => screen.getByRole("button", { name: "Send reply" });
  const polishButton = () => screen.getByRole("button", { name: "Polish" });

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

  it("starts with an empty, labelled reply box, then disabled Polish and Send reply buttons", () => {
    renderWithQueryClient(<ReplyForm ticketId={7} />);

    expect(replyBox()).toHaveValue("");
    expect(replyBox()).not.toHaveAttribute("aria-invalid", "true");
    expect(screen.getAllByRole("button")).toEqual([polishButton(), sendButton()]);
    expect(polishButton()).toHaveAttribute("type", "button");
    expect(polishButton()).toBeDisabled();
    expect(sendButton()).toBeDisabled();
  });

  it("does not show an error when the empty box loses focus", () => {
    renderWithQueryClient(<ReplyForm ticketId={7} />);

    fireEvent.focus(replyBox());
    fireEvent.blur(replyBox());

    expect(screen.queryByText("Write a reply.")).not.toBeInTheDocument();
  });

  it("enables Polish and Send reply once there is text, and disables them when the box is cleared", () => {
    renderWithQueryClient(<ReplyForm ticketId={7} />);

    type("Thanks");
    expect(polishButton()).toBeEnabled();
    expect(sendButton()).toBeEnabled();

    type("");
    expect(polishButton()).toBeDisabled();
    expect(sendButton()).toBeDisabled();
  });

  it("keeps Polish and Send reply disabled when the box has only spaces and new lines", () => {
    const post = vi.spyOn(api, "post");
    renderWithQueryClient(<ReplyForm ticketId={7} />);

    type("  \n  ");
    fireEvent.click(polishButton());
    fireEvent.click(sendButton());

    expect(polishButton()).toBeDisabled();
    expect(sendButton()).toBeDisabled();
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

  it("clears the error as soon as the reply is fixed", async () => {
    renderWithQueryClient(<ReplyForm ticketId={7} />);
    type("x".repeat(10_001));
    fireEvent.click(sendButton());
    await screen.findByText("Reply must be at most 10,000 characters.");

    type("Thanks");

    await waitFor(() =>
      expect(
        screen.queryByText("Reply must be at most 10,000 characters."),
      ).not.toBeInTheDocument(),
    );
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
    // The box is empty again, so there is nothing to send.
    expect(sendButton()).toBeDisabled();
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

  describe("Polish", () => {
    it("shows the error and the field's error state for a draft over 10,000 characters", async () => {
      const post = vi.spyOn(api, "post");
      renderWithQueryClient(<ReplyForm ticketId={7} />);

      type("x".repeat(10_001));
      fireEvent.click(polishButton());

      expect(
        await screen.findByText("Reply must be at most 10,000 characters."),
      ).toBeInTheDocument();
      expect(replyBox()).toHaveAttribute("aria-invalid", "true");
      expect(replyBox()).toHaveAttribute("aria-describedby", "reply-body-error");
      expect(post).not.toHaveBeenCalled();
    });

    it("sends the trimmed draft to POST /api/tickets/:id/replies/polish and puts the result in the box", async () => {
      const post = vi
        .spyOn(api, "post")
        .mockResolvedValue({ data: { body: "Hello Riya,\n\nWe have refunded you." } } as AxiosResponse);
      renderWithQueryClient(<ReplyForm ticketId={7} />);

      type("  refund done ok  ");
      fireEvent.click(polishButton());

      await waitFor(() => expect(replyBox()).toHaveValue("Hello Riya,\n\nWe have refunded you."));
      expect(post).toHaveBeenCalledWith("/tickets/7/replies/polish", { body: "refund done ok" });
      expect(post).toHaveBeenCalledTimes(1);
      expect(polishButton()).toBeEnabled();
      expect(sendButton()).toBeEnabled();
    });

    it('locks the box and both buttons and shows "Polishing..." while it waits', async () => {
      vi.spyOn(api, "post").mockReturnValue(new Promise(() => {}));
      renderWithQueryClient(<ReplyForm ticketId={7} />);

      type("refund done");
      fireEvent.click(polishButton());

      expect(await screen.findByRole("button", { name: "Polishing..." })).toBeDisabled();
      expect(sendButton()).toBeDisabled();
      expect(replyBox()).toHaveAttribute("readonly");
    });

    it("shows an error and keeps the draft when polishing fails", async () => {
      vi.spyOn(api, "post").mockRejectedValue(httpError(503));
      renderWithQueryClient(<ReplyForm ticketId={7} />);

      type("refund done");
      fireEvent.click(polishButton());

      expect(
        await screen.findByText(
          "The AI is busy right now. Try again in a minute, or send your reply as it is.",
        ),
      ).toBeInTheDocument();
      expect(replyBox()).toHaveValue("refund done");
      expect(polishButton()).toBeEnabled();
      expect(sendButton()).toBeEnabled();
    });

    it("says when the daily AI limit is reached", async () => {
      vi.spyOn(api, "post").mockRejectedValue(httpError(503, { code: "daily_limit" }));
      renderWithQueryClient(<ReplyForm ticketId={7} />);

      type("refund done");
      fireEvent.click(polishButton());

      expect(
        await screen.findByText(
          "The daily AI limit has been reached. Try again later, or send your reply as it is.",
        ),
      ).toBeInTheDocument();
      expect(replyBox()).toHaveValue("refund done");
    });

    it("does not send the reply: the agent sends the polished text with Send reply", async () => {
      const post = vi
        .spyOn(api, "post")
        .mockResolvedValueOnce({ data: { body: "We have refunded you." } } as AxiosResponse)
        .mockResolvedValueOnce({ data: { ticket } } as AxiosResponse);
      renderWithQueryClient(<ReplyForm ticketId={7} />);

      type("refund done");
      fireEvent.click(polishButton());
      await waitFor(() => expect(replyBox()).toHaveValue("We have refunded you."));
      expect(post).not.toHaveBeenCalledWith("/tickets/7/replies", expect.anything());

      fireEvent.click(sendButton());

      await waitFor(() =>
        expect(post).toHaveBeenCalledWith("/tickets/7/replies", { body: "We have refunded you." }),
      );
    });
  });
});
