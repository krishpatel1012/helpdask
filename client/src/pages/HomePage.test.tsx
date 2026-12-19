import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Role } from "../lib/role";
import { renderWithQueryClient } from "../test/render";
import { greeting, HomePage } from "./HomePage";

// Who is logged in.
const session = vi.hoisted(() => ({ role: "agent" }));
vi.mock("../lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: { user: { name: "Asha", role: session.role } }, isPending: false }),
  },
}));

describe("greeting", () => {
  it("follows the time of day", () => {
    expect(greeting(0)).toBe("Good morning");
    expect(greeting(11)).toBe("Good morning");
    expect(greeting(12)).toBe("Good afternoon");
    expect(greeting(17)).toBe("Good afternoon");
    expect(greeting(18)).toBe("Good evening");
    expect(greeting(23)).toBe("Good evening");
  });
});

describe("HomePage", () => {
  beforeEach(() => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
  });

  const requested = () => vi.mocked(api.get).mock.calls.map(([url]) => url);

  it("shows the team workload to admins", () => {
    session.role = Role.Admin;
    renderWithQueryClient(<HomePage />, { route: "/" });

    expect(screen.getByRole("heading", { name: "Team workload" })).toBeInTheDocument();
    expect(requested()).toContain("/dashboard/workload");
  });

  it("neither shows nor requests it for agents", () => {
    session.role = Role.Agent;
    renderWithQueryClient(<HomePage />, { route: "/" });

    expect(screen.queryByRole("heading", { name: "Team workload" })).not.toBeInTheDocument();
    expect(requested()).not.toContain("/dashboard/workload");
  });
});
