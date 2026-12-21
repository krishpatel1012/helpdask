import { fireEvent, screen, waitFor } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Role } from "../lib/role";
import type { User } from "../lib/users";
import { renderWithQueryClient } from "../test/render";
import { EditUserDialog } from "./EditUserDialog";

const agent: User = {
  id: "u2",
  name: "Bob Agent",
  email: "bob@example.com",
  role: Role.Agent,
  banned: false,
  image: null,
  createdAt: "2026-02-20T10:00:00.000Z",
};

async function openDialog(user = agent) {
  fireEvent.click(screen.getByRole("button", { name: `Edit ${user.name}` }));
  return screen.findByRole("dialog", { name: "Edit user" });
}

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
}

function mockPatch() {
  return vi.spyOn(api, "patch").mockResolvedValue({ data: { user: agent } } as AxiosResponse);
}

describe("EditUserDialog", () => {
  it("opens a form with the user's name and email, an empty password and no role", async () => {
    renderWithQueryClient(<EditUserDialog user={agent} />);
    await openDialog();

    expect(screen.getByLabelText("Name")).toHaveValue(agent.name);
    expect(screen.getByLabelText("Email")).toHaveValue(agent.email);
    expect(screen.getByLabelText("New password")).toHaveValue("");
    expect(screen.queryByLabelText("Role")).not.toBeInTheDocument();
    expect(screen.getByText("Leave empty to keep the current password.")).toBeInTheDocument();
  });

  it("does not send a password when the field is left empty", async () => {
    const patch = mockPatch();
    renderWithQueryClient(<EditUserDialog user={agent} />);
    await openDialog();

    change("Name", "Bobby Agent");
    save();

    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith("/users/u2", {
        name: "Bobby Agent",
        email: agent.email,
      }),
    );
  });

  it("sends the new password when one is typed", async () => {
    const patch = mockPatch();
    renderWithQueryClient(<EditUserDialog user={agent} />);
    await openDialog();

    change("New password", "new-secret-pw");
    save();

    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith("/users/u2", {
        name: agent.name,
        email: agent.email,
        password: "new-secret-pw",
      }),
    );
  });

  it("closes the dialog after saving", async () => {
    mockPatch();
    renderWithQueryClient(<EditUserDialog user={agent} />);
    await openDialog();

    save();

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows validation errors and does not send invalid data", async () => {
    const patch = vi.spyOn(api, "patch");
    renderWithQueryClient(<EditUserDialog user={agent} />);
    await openDialog();

    change("Name", "Al");
    change("Email", "not-an-email");
    change("New password", "short");
    save();

    expect(await screen.findByText("Name must be at least 3 characters.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Password must be at least 8 characters.")).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it("shows an error on the email field when the email is taken", async () => {
    vi.spyOn(api, "patch").mockRejectedValue(
      new AxiosError("Conflict", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 409,
      } as AxiosResponse),
    );
    renderWithQueryClient(<EditUserDialog user={agent} />);
    await openDialog();

    change("Email", "taken@example.com");
    save();

    expect(await screen.findByText("A user with this email already exists.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows an alert when the server fails", async () => {
    vi.spyOn(api, "patch").mockRejectedValue(new Error("Network Error"));
    renderWithQueryClient(<EditUserDialog user={agent} />);
    await openDialog();

    save();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save the changes. Please try again.",
    );
  });

  it("disables the save button while saving", async () => {
    vi.spyOn(api, "patch").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<EditUserDialog user={agent} />);
    await openDialog();

    save();

    expect(await screen.findByRole("button", { name: "Saving..." })).toBeDisabled();
  });

  it("discards unsaved changes when cancelled", async () => {
    const patch = vi.spyOn(api, "patch");
    renderWithQueryClient(<EditUserDialog user={agent} />);
    await openDialog();
    change("Name", "Changed Name");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await openDialog();

    expect(screen.getByLabelText("Name")).toHaveValue(agent.name);
    expect(patch).not.toHaveBeenCalled();
  });
});
