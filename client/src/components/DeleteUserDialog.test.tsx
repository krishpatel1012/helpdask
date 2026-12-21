import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Role } from "../lib/role";
import type { User } from "../lib/users";
import { renderWithQueryClient } from "../test/render";
import { DeleteUserDialog } from "./DeleteUserDialog";

const agent: User = {
  id: "u2",
  name: "Bob Agent",
  email: "bob@example.com",
  role: Role.Agent,
  banned: false,
  image: null,
  createdAt: "2026-02-20T10:00:00.000Z",
};

async function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: `Delete ${agent.name}` }));
  return screen.findByRole("alertdialog", { name: "Delete user?" });
}

function confirm() {
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
}

describe("DeleteUserDialog", () => {
  it("asks for confirmation, naming the user", async () => {
    const del = vi.spyOn(api, "delete");
    renderWithQueryClient(<DeleteUserDialog user={agent} />);

    const dialog = await openDialog();

    expect(dialog).toHaveTextContent(
      "Bob Agent (bob@example.com) will be removed and can no longer sign in.",
    );
    expect(del).not.toHaveBeenCalled();
  });

  it("does nothing when cancelled", async () => {
    const del = vi.spyOn(api, "delete");
    renderWithQueryClient(<DeleteUserDialog user={agent} />);
    await openDialog();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(del).not.toHaveBeenCalled();
  });

  it("deletes the user and closes the dialog", async () => {
    const del = vi.spyOn(api, "delete").mockResolvedValue({ status: 204 } as AxiosResponse);
    renderWithQueryClient(<DeleteUserDialog user={agent} />);
    await openDialog();

    confirm();

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(del).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledWith("/users/u2");
  });

  it("disables both buttons while deleting", async () => {
    vi.spyOn(api, "delete").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<DeleteUserDialog user={agent} />);
    await openDialog();

    confirm();

    expect(await screen.findByRole("button", { name: "Deleting..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });

  it("shows an error and stays open when deleting fails", async () => {
    vi.spyOn(api, "delete").mockRejectedValue(new Error("Network Error"));
    renderWithQueryClient(<DeleteUserDialog user={agent} />);
    const dialog = await openDialog();

    confirm();

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Could not delete the user. Please try again.",
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
  });

  it("opens without the old error after being closed", async () => {
    vi.spyOn(api, "delete").mockRejectedValue(new Error("Network Error"));
    renderWithQueryClient(<DeleteUserDialog user={agent} />);
    const dialog = await openDialog();
    confirm();
    await within(dialog).findByRole("alert");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await openDialog();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
