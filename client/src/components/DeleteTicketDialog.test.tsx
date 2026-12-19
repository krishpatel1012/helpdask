import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
import { Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { type Ticket, TicketStatus } from "../lib/tickets";
import { renderWithQueryClient } from "../test/render";
import { DeleteTicketDialog } from "./DeleteTicketDialog";

const ticket: Ticket = {
  id: 7,
  subject: "Refund for my course",
  studentEmail: "riya@example.com",
  studentName: "Riya Shah",
  status: TicketStatus.Open,
  category: null,
  createdAt: "2026-12-14T11:30:00.000Z",
};

async function openDialog() {
  renderWithQueryClient(
    <Routes>
      <Route
        path="/tickets/:id"
        element={<DeleteTicketDialog ticket={ticket} listPath="/my-tickets?page=2" />}
      />
      <Route path="/my-tickets" element={<p>My tickets list</p>} />
    </Routes>,
    { route: "/tickets/7" },
  );
  fireEvent.click(screen.getByRole("button", { name: "Delete ticket" }));
  return screen.findByRole("alertdialog", { name: "Delete ticket?" });
}

describe("DeleteTicketDialog", () => {
  it("asks for confirmation, naming the ticket, and does nothing when cancelled", async () => {
    const del = vi.spyOn(api, "delete");
    const dialog = await openDialog();
    expect(dialog).toHaveTextContent("Ticket #7 (Refund for my course) will be deleted.");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(del).not.toHaveBeenCalled();
  });

  it("deletes the ticket and goes back to the list", async () => {
    const del = vi.spyOn(api, "delete").mockResolvedValue({ status: 204 } as AxiosResponse);
    await openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("My tickets list")).toBeInTheDocument();
    expect(del).toHaveBeenCalledWith("/tickets/7");
  });

  it("goes back to the list when the ticket was already deleted (404)", async () => {
    vi.spyOn(api, "delete").mockRejectedValue(
      new AxiosError("Not found", "404", undefined, null, { status: 404 } as AxiosResponse),
    );
    await openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("My tickets list")).toBeInTheDocument();
  });

  it("shows an error and stays open when deleting fails", async () => {
    vi.spyOn(api, "delete").mockRejectedValue(new Error("Network Error"));
    const dialog = await openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Could not delete the ticket. Please try again.",
    );
    expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
  });
});
