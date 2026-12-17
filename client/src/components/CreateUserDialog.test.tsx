import { fireEvent, screen, waitFor } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { renderWithQueryClient } from "../test/render";
import { CreateUserDialog } from "./CreateUserDialog";

const valid = { name: "Dana Agent", email: "dana@example.com", password: "secret-password" };

async function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "New user" }));
  return screen.findByRole("dialog", { name: "New user" });
}

function fill(values: { name: string; email: string; password: string }) {
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: values.name } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: values.email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: values.password } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Create user" }));
}

describe("CreateUserDialog", () => {
  it("opens a form with name, email and password", async () => {
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();

    expect(screen.getByLabelText("Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
  });

  it("shows validation errors and does not send invalid data", async () => {
    const post = vi.spyOn(api, "post");
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();

    fill({ name: "Al", email: "not-an-email", password: "short" });
    submit();

    expect(await screen.findByText("Name must be at least 3 characters.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Password must be at least 8 characters.")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("shows no errors when a field loses focus or the dialog is cancelled", async () => {
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();

    const name = screen.getByLabelText("Name");
    fireEvent.focus(name);
    fireEvent.blur(name);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await openDialog();
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText("Name must be at least 3 characters.")).not.toBeInTheDocument();
  });

  it("starts with an empty form after being cancelled", async () => {
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();
    fill({ name: "Al", email: "x", password: "y" });
    submit();
    await screen.findByText("Name must be at least 3 characters.");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await openDialog();

    expect(screen.getByLabelText("Name")).toHaveValue("");
    expect(screen.queryByText("Name must be at least 3 characters.")).not.toBeInTheDocument();
  });

  it("creates the user and closes the dialog", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({
      data: { user: { id: "u9", ...valid, role: "agent", banned: false, createdAt: "" } },
    } as AxiosResponse);
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();

    fill(valid);
    submit();

    await waitFor(() => expect(post).toHaveBeenCalledWith("/users", valid));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows an error on the email field when the email is taken", async () => {
    vi.spyOn(api, "post").mockRejectedValue(
      new AxiosError("Conflict", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 409,
      } as AxiosResponse),
    );
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();

    fill(valid);
    submit();

    expect(await screen.findByText("A user with this email already exists.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("says so when the email belonged to a deleted user", async () => {
    const message = "This email belonged to a deleted user and can't be used again.";
    vi.spyOn(api, "post").mockRejectedValue(
      new AxiosError("Conflict", "ERR_BAD_REQUEST", undefined, undefined, {
        status: 409,
        data: { error: message },
      } as AxiosResponse),
    );
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();

    fill(valid);
    submit();

    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it("clears an error as soon as the field is fixed", async () => {
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();
    fill({ ...valid, name: "Al" });
    submit();
    await screen.findByText("Name must be at least 3 characters.");

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ali" } });

    await waitFor(() =>
      expect(screen.queryByText("Name must be at least 3 characters.")).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "false");
  });

  it("marks an invalid field and links it to its error message", async () => {
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();
    fill({ ...valid, email: "bad" });
    submit();

    const email = screen.getByLabelText("Email");
    await waitFor(() => expect(email).toHaveAttribute("aria-invalid", "true"));
    expect(email).toHaveAccessibleDescription("Enter a valid email address.");
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "false");
  });

  it("sends trimmed name and email", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: { user: {} } } as AxiosResponse);
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();

    fill({ name: "  Dana Agent ", email: " dana@example.com ", password: valid.password });
    submit();

    await waitFor(() => expect(post).toHaveBeenCalledWith("/users", valid));
  });

  it("disables the submit button while the user is being created", async () => {
    // A request that never finishes keeps the form in its pending state.
    vi.spyOn(api, "post").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();

    fill(valid);
    submit();

    const button = await screen.findByRole("button", { name: "Creating..." });
    expect(button).toBeDisabled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("closes without sending when the X button is clicked", async () => {
    const post = vi.spyOn(api, "post");
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();
    fill(valid);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(post).not.toHaveBeenCalled();
  });

  it("shows an alert when the server fails", async () => {
    vi.spyOn(api, "post").mockRejectedValue(new Error("Network Error"));
    renderWithQueryClient(<CreateUserDialog />);
    await openDialog();

    fill(valid);
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not create the user. Please try again.",
    );
  });
});
