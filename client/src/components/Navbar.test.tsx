import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { renderWithQueryClient } from "../test/render";
import { Navbar } from "./Navbar";

vi.mock("../lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: null, refetch: async () => {} }) },
}));

beforeEach(() => {
  // The counts and notifications don't matter here: they never finish loading.
  vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
});

describe("Navbar", () => {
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
