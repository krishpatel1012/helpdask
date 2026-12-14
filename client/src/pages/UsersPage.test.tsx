import { screen, within } from "@testing-library/react";
import type { AxiosResponse } from "axios";
import { describe, expect, it, vi } from "vitest";
import { api } from "../lib/api";
import { Role } from "../lib/role";
import type { User } from "../lib/users";
import { renderWithQueryClient } from "../test/render";
import { UsersPage } from "./UsersPage";

const admin: User = {
  id: "u1",
  name: "Alice Admin",
  email: "alice@example.com",
  role: Role.Admin,
  banned: false,
  createdAt: "2026-01-15T10:00:00.000Z",
};
const agent: User = {
  id: "u2",
  name: "Bob Agent",
  email: "bob@example.com",
  role: Role.Agent,
  banned: false,
  createdAt: "2026-02-20T10:00:00.000Z",
};
const disabledAgent: User = {
  id: "u3",
  name: "Carol Disabled",
  email: "carol@example.com",
  role: Role.Agent,
  banned: true,
  createdAt: "2026-03-05T10:00:00.000Z",
};

// Makes GET /api/users answer with `users`.
function mockUsers(users: User[]) {
  return vi
    .spyOn(api, "get")
    .mockResolvedValue({ data: { users } } as AxiosResponse<{ users: User[] }>);
}

// The table row that contains `text` (e.g. a user's email).
function rowWith(text: string) {
  const row = screen.getByRole("cell", { name: text }).closest("tr");
  if (!row) throw new Error(`No row contains "${text}"`);
  return within(row);
}

describe("UsersPage", () => {
  it("requests the users from GET /api/users", async () => {
    const get = mockUsers([admin]);
    renderWithQueryClient(<UsersPage />);

    await screen.findByText(admin.email);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith("/users", { signal: expect.any(AbortSignal) });
  });

  it("shows skeleton rows while the users are loading", () => {
    // A request that never finishes keeps the page in its loading state.
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    renderWithQueryClient(<UsersPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Users" })).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Users" });
    expect(table).toHaveAttribute("aria-busy", "true");
    // Header row + 3 placeholder rows, with no user data yet.
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(within(table).queryByRole("cell", { name: /@/ })).not.toBeInTheDocument();
  });

  it("lists every user with name, email, role, status and created date", async () => {
    mockUsers([admin, agent, disabledAgent]);
    renderWithQueryClient(<UsersPage />);

    const table = await screen.findByRole("table", { name: "Users" });
    await within(table).findByText(admin.email);
    expect(table).toHaveAttribute("aria-busy", "false");

    const headers = within(table).getAllByRole("columnheader").map((th) => th.textContent);
    expect(headers).toEqual(["Name", "Email", "Role", "Status", "Created"]);
    // Header row + one row per user, in the order the API returned them.
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(4);
    expect(rows[1]).toHaveTextContent(admin.name);
    expect(rows[2]).toHaveTextContent(agent.name);
    expect(rows[3]).toHaveTextContent(disabledAgent.name);

    const adminRow = rowWith(admin.email);
    expect(adminRow.getByText(admin.name)).toBeInTheDocument();
    expect(adminRow.getByText("Admin")).toBeInTheDocument();
    expect(adminRow.getByText("Active")).toBeInTheDocument();
    expect(
      adminRow.getByText(new Date(admin.createdAt).toLocaleDateString()),
    ).toBeInTheDocument();

    const agentRow = rowWith(agent.email);
    expect(agentRow.getByText("Agent")).toBeInTheDocument();
    expect(agentRow.getByText("Active")).toBeInTheDocument();

    const disabledRow = rowWith(disabledAgent.email);
    expect(disabledRow.getByText("Agent")).toBeInTheDocument();
    expect(disabledRow.getByText("Disabled")).toBeInTheDocument();
    expect(disabledRow.queryByText("Active")).not.toBeInTheDocument();
  });

  it("shows a user without a role as an agent", async () => {
    mockUsers([{ ...agent, role: null, banned: null }]);
    renderWithQueryClient(<UsersPage />);

    await screen.findByText(agent.email);
    const row = rowWith(agent.email);
    expect(row.getByText("Agent")).toBeInTheDocument();
    expect(row.getByText("Active")).toBeInTheDocument();
  });

  it("shows a message instead of the table when there are no users", async () => {
    mockUsers([]);
    renderWithQueryClient(<UsersPage />);

    expect(await screen.findByText("No users yet.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows an error alert when the users cannot be loaded", async () => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("Request failed with status code 500"));
    renderWithQueryClient(<UsersPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load the users. Please try again.");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
