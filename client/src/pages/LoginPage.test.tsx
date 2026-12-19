import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { authClient } from "../lib/auth-client";
import { LoginPage } from "./LoginPage";

vi.mock("../lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
    signIn: { email: vi.fn() },
  },
}));

function renderPage() {
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );
  return {
    email: screen.getByLabelText("Email"),
    password: screen.getByLabelText("Password"),
    submit: screen.getByRole("button", { name: "Sign in" }),
  };
}

// Validation is asynchronous: give an unwanted error the time to appear.
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

describe("LoginPage", () => {
  beforeEach(() => {
    vi.mocked(authClient.signIn.email).mockReset();
  });

  it("shows no error when empty fields lose focus", async () => {
    const { email, password } = renderPage();
    for (const field of [email, password]) {
      fireEvent.focus(field);
      fireEvent.blur(field);
    }
    await settle();
    expect(screen.queryByText("Email is required.")).toBeNull();
    expect(screen.queryByText("Password is required.")).toBeNull();
  });

  it("shows no error when filled fields lose focus", async () => {
    const { email, password } = renderPage();
    fireEvent.change(email, { target: { value: "a@example.com" } });
    fireEvent.blur(email);
    fireEvent.change(password, { target: { value: "secret" } });
    fireEvent.blur(password);
    await settle();
    expect(screen.queryByText("Email is required.")).toBeNull();
    expect(screen.queryByText("Password is required.")).toBeNull();
  });

  it("shows the errors on submit, and removes one when its field is filled", async () => {
    const { email, submit } = renderPage();
    fireEvent.click(submit);
    await screen.findByText("Email is required.");
    await screen.findByText("Password is required.");
    expect(authClient.signIn.email).not.toHaveBeenCalled();

    fireEvent.change(email, { target: { value: "a@example.com" } });
    await waitFor(() => expect(screen.queryByText("Email is required.")).toBeNull());
    expect(screen.queryByText("Password is required.")).not.toBeNull();
  });

  it("shows and hides the password without submitting or losing it", async () => {
    const { password } = renderPage();
    fireEvent.change(password, { target: { value: "secret" } });
    expect(password).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");
    expect(password).toHaveValue("secret");

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password).toHaveAttribute("type", "password");
    await settle();
    expect(screen.queryByText("Email is required.")).toBeNull();
    expect(authClient.signIn.email).not.toHaveBeenCalled();
  });

  it("hides a shown password when the form is submitted", async () => {
    vi.mocked(authClient.signIn.email).mockResolvedValue({ data: null, error: { status: 401 } } as never);
    const { email, password, submit } = renderPage();
    fireEvent.change(email, { target: { value: "a@example.com" } });
    fireEvent.change(password, { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    fireEvent.click(submit);

    await screen.findByText("Invalid email or password.");
    expect(password).toHaveAttribute("type", "password");
  });
});
