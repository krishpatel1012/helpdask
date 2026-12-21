import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { renderWithQueryClient } from "../test/render";
import { Navbar } from "./Navbar";

const session = vi.hoisted(() => ({ data: null as object | null }));
vi.mock("../lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: session.data, refetch: async () => {} }) },
}));

beforeEach(() => {
  session.data = null;
  // The counts and notifications don't matter here: they never finish loading.
  vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
});

describe("Navbar", () => {
  it("shows the user's photo in the profile, which opens Your photo", () => {
    session.data = {
      user: { name: "Asha Agent", email: "asha@example.com", role: "agent", image: "/api/photos/1?v=1" },
    };
    renderWithQueryClient(<Navbar />, { route: "/" });

    const profile = screen.getByRole("button", { name: /Asha Agent.*Change your photo/ });
    expect(profile.querySelector("img")).toHaveAttribute("src", "/api/photos/1?v=1");
    fireEvent.click(profile);
    expect(screen.getByRole("dialog", { name: "Your photo" })).toBeInTheDocument();
  });

  it("opens My tickets on the open ones, which its count is about", () => {
    renderWithQueryClient(<Navbar />, { route: "/" });

    expect(screen.getByRole("link", { name: "My tickets" })).toHaveAttribute(
      "href",
      "/my-tickets?status=Open",
    );
  });

  it("keeps My tickets active with another status filter", () => {
    renderWithQueryClient(<Navbar />, { route: "/my-tickets?status=Resolved" });

    expect(screen.getByRole("link", { name: "My tickets" })).toHaveAttribute("aria-current", "page");
  });
});
