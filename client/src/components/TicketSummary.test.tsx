import { fireEvent, screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { renderWithQueryClient } from "../test/render";
import { TicketSummary } from "./TicketSummary";

function httpError(status: number, code?: string) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError("Request failed", String(status), config, null, {
    status,
    statusText: "",
    headers: {},
    config,
    data: { error: "The AI is busy right now. Try again in a minute.", code },
  });
}

function answer(summary: string) {
  return { data: { summary } } as AxiosResponse;
}

const summarizeButton = () => screen.getByRole("button", { name: "Summarize" });

describe("TicketSummary", () => {
  it("shows only the Summarize button until it is clicked", () => {
    const post = vi.spyOn(api, "post");
    renderWithQueryClient(<TicketSummary ticketId={7} />);

    expect(summarizeButton()).toHaveAttribute("type", "button");
    expect(summarizeButton()).toBeEnabled();
    expect(screen.queryByText("Summary")).not.toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("asks POST /api/tickets/:id/summary and shows the summary as text", async () => {
    const post = vi
      .spyOn(api, "post")
      .mockResolvedValue(answer("Riya wants a refund.\n<b>not html</b>"));
    renderWithQueryClient(<TicketSummary ticketId={7} />);

    fireEvent.click(summarizeButton());

    const text = await screen.findByText(/Riya wants a refund/);
    expect(post).toHaveBeenCalledWith("/tickets/7/summary");
    expect(screen.getByText("Summary")).toBeInTheDocument();
    expect(text.textContent).toBe("Riya wants a refund.\n<b>not html</b>");
    expect(text.querySelector("b")).toBeNull();
  });

  it("writes a new summary on every click", async () => {
    const post = vi
      .spyOn(api, "post")
      .mockResolvedValueOnce(answer("First summary."))
      .mockResolvedValueOnce(answer("Second summary."));
    renderWithQueryClient(<TicketSummary ticketId={7} />);

    fireEvent.click(summarizeButton());
    await screen.findByText("First summary.");
    fireEvent.click(summarizeButton());

    expect(await screen.findByText("Second summary.")).toBeInTheDocument();
    expect(screen.queryByText("First summary.")).not.toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('shows a skeleton and a disabled "Summarizing..." button while it waits', async () => {
    vi.spyOn(api, "post").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<TicketSummary ticketId={7} />);

    fireEvent.click(summarizeButton());

    expect(await screen.findByRole("button", { name: "Summarizing..." })).toBeDisabled();
    expect(screen.getByRole("status", { name: "Loading summary" })).toBeInTheDocument();
  });

  it("shows the busy message when the AI fails, and can try again", async () => {
    vi.spyOn(api, "post")
      .mockRejectedValueOnce(httpError(503))
      .mockResolvedValueOnce(answer("Riya wants a refund."));
    renderWithQueryClient(<TicketSummary ticketId={7} />);

    fireEvent.click(summarizeButton());
    expect(
      await screen.findByText("The AI is busy right now. Try again in a minute."),
    ).toBeInTheDocument();

    fireEvent.click(summarizeButton());
    await waitFor(() => expect(screen.getByText("Riya wants a refund.")).toBeInTheDocument());
    expect(
      screen.queryByText("The AI is busy right now. Try again in a minute."),
    ).not.toBeInTheDocument();
  });

  it("says when the daily AI limit is reached", async () => {
    vi.spyOn(api, "post").mockRejectedValue(httpError(503, "daily_limit"));
    renderWithQueryClient(<TicketSummary ticketId={7} />);

    fireEvent.click(summarizeButton());

    expect(
      await screen.findByText("The daily AI limit has been reached. Try again later."),
    ).toBeInTheDocument();
  });
});
