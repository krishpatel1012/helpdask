import { fireEvent, screen, waitFor, within } from "@testing-library/react";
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
  image: null,
  createdAt: "2026-01-15T10:00:00.000Z",
};
const agent: User = {
  id: "u2",
  name: "Bob Agent",
  email: "bob@example.com",
  role: Role.Agent,
  banned: false,
  image: null,
  createdAt: "2026-02-20T10:00:00.000Z",
};
const disabledAgent: User = {
  id: "u3",
  name: "Carol Disabled",
  email: "carol@example.com",
  role: Role.Agent,
  banned: true,
  image: null,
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
    expect(headers).toEqual(["Name", "Email", "Role", "Status", "Created", "Actions"]);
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

  describe("creating a user", () => {
    const newAgent: User = {
      id: "u4",
      name: "Dana New",
      email: "dana@example.com",
      role: Role.Agent,
      banned: false,
      image: null,
      createdAt: "2026-04-01T10:00:00.000Z",
    };

    async function submitNewUser() {
      fireEvent.click(screen.getByRole("button", { name: "New user" }));
      await screen.findByRole("dialog", { name: "New user" });
      fireEvent.change(screen.getByLabelText("Name"), { target: { value: newAgent.name } });
      fireEvent.change(screen.getByLabelText("Email"), { target: { value: newAgent.email } });
      fireEvent.change(screen.getByLabelText("Password"), {
        target: { value: "secret-password" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Create user" }));
    }

    it("shows a New user button next to the heading", async () => {
      mockUsers([admin]);
      renderWithQueryClient(<UsersPage />);

      await screen.findByText(admin.email);
      expect(screen.getByRole("button", { name: "New user" })).toBeInTheDocument();
    });

    it("adds the new user to the table and closes the dialog", async () => {
      const get = vi
        .spyOn(api, "get")
        .mockResolvedValueOnce({ data: { users: [admin] } } as AxiosResponse)
        .mockResolvedValue({ data: { users: [admin, newAgent] } } as AxiosResponse);
      const post = vi
        .spyOn(api, "post")
        .mockResolvedValue({ data: { user: newAgent } } as AxiosResponse);
      renderWithQueryClient(<UsersPage />);
      await screen.findByText(admin.email);

      await submitNewUser();

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(post).toHaveBeenCalledWith("/users", {
        name: newAgent.name,
        email: newAgent.email,
        password: "secret-password",
      });
      // The list is fetched again after the user is created.
      expect(get).toHaveBeenCalledTimes(2);
      const row = rowWith(newAgent.email);
      expect(row.getByText(newAgent.name)).toBeInTheDocument();
      expect(row.getByText("Agent")).toBeInTheDocument();
    });

    it("keeps the dialog open and the table unchanged when creating fails", async () => {
      const get = mockUsers([admin]);
      vi.spyOn(api, "post").mockRejectedValue(new Error("Network Error"));
      renderWithQueryClient(<UsersPage />);
      await screen.findByText(admin.email);

      await submitNewUser();

      const dialog = await screen.findByRole("dialog", { name: "New user" });
      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Could not create the user. Please try again.",
      );
      expect(get).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("cell", { name: newAgent.email })).not.toBeInTheDocument();
    });

    it("does not send the form when the name is shorter than 3 characters", async () => {
      mockUsers([admin]);
      const post = vi.spyOn(api, "post");
      renderWithQueryClient(<UsersPage />);
      await screen.findByText(admin.email);

      fireEvent.click(screen.getByRole("button", { name: "New user" }));
      await screen.findByRole("dialog", { name: "New user" });
      fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Al" } });
      fireEvent.click(screen.getByRole("button", { name: "Create user" }));

      expect(await screen.findByText("Name must be at least 3 characters.")).toBeInTheDocument();
      expect(post).not.toHaveBeenCalled();
    });
  });

  describe("editing a user", () => {
    it("shows an Edit button on every row", async () => {
      mockUsers([admin, agent, disabledAgent]);
      renderWithQueryClient(<UsersPage />);
      await screen.findByText(admin.email);

      for (const user of [admin, agent, disabledAgent]) {
        expect(
          rowWith(user.email).getByRole("button", { name: `Edit ${user.name}` }),
        ).toBeInTheDocument();
      }
    });

    it("opens the dialog with that row's data", async () => {
      mockUsers([admin, agent]);
      renderWithQueryClient(<UsersPage />);
      await screen.findByText(agent.email);

      fireEvent.click(screen.getByRole("button", { name: `Edit ${agent.name}` }));
      await screen.findByRole("dialog", { name: "Edit user" });

      expect(screen.getByLabelText("Name")).toHaveValue(agent.name);
      expect(screen.getByLabelText("Email")).toHaveValue(agent.email);
      expect(screen.getByLabelText("New password")).toHaveValue("");
    });

    it("shows the saved changes in the table and closes the dialog", async () => {
      const renamed = { ...agent, name: "Bobby Renamed" };
      const get = vi
        .spyOn(api, "get")
        .mockResolvedValueOnce({ data: { users: [admin, agent] } } as AxiosResponse)
        .mockResolvedValue({ data: { users: [admin, renamed] } } as AxiosResponse);
      const patch = vi
        .spyOn(api, "patch")
        .mockResolvedValue({ data: { user: renamed } } as AxiosResponse);
      renderWithQueryClient(<UsersPage />);
      await screen.findByText(agent.email);

      fireEvent.click(screen.getByRole("button", { name: `Edit ${agent.name}` }));
      await screen.findByRole("dialog", { name: "Edit user" });
      fireEvent.change(screen.getByLabelText("Name"), { target: { value: renamed.name } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(patch).toHaveBeenCalledWith(`/users/${agent.id}`, {
        name: renamed.name,
        email: agent.email,
      });
      // The list is fetched again after saving.
      expect(get).toHaveBeenCalledTimes(2);
      expect(rowWith(agent.email).getByText(renamed.name)).toBeInTheDocument();
    });
  });

  describe("deleting a user", () => {
    it("shows a Delete button for agents but not for admins", async () => {
      mockUsers([admin, agent, disabledAgent]);
      renderWithQueryClient(<UsersPage />);
      await screen.findByText(admin.email);

      expect(
        rowWith(admin.email).queryByRole("button", { name: `Delete ${admin.name}` }),
      ).not.toBeInTheDocument();
      expect(
        rowWith(agent.email).getByRole("button", { name: `Delete ${agent.name}` }),
      ).toBeInTheDocument();
      expect(
        rowWith(disabledAgent.email).getByRole("button", { name: `Delete ${disabledAgent.name}` }),
      ).toBeInTheDocument();
    });

    it("removes the row after the deletion is confirmed", async () => {
      const get = vi
        .spyOn(api, "get")
        .mockResolvedValueOnce({ data: { users: [admin, agent] } } as AxiosResponse)
        .mockResolvedValue({ data: { users: [admin] } } as AxiosResponse);
      const del = vi.spyOn(api, "delete").mockResolvedValue({ status: 204 } as AxiosResponse);
      renderWithQueryClient(<UsersPage />);
      await screen.findByText(agent.email);

      fireEvent.click(screen.getByRole("button", { name: `Delete ${agent.name}` }));
      await screen.findByRole("alertdialog", { name: "Delete user?" });
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));

      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      expect(del).toHaveBeenCalledWith(`/users/${agent.id}`);
      // The list is fetched again after deleting.
      expect(get).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole("cell", { name: agent.email })).not.toBeInTheDocument();
      expect(screen.getByRole("cell", { name: admin.email })).toBeInTheDocument();
    });

    it("keeps the row when the deletion is cancelled", async () => {
      mockUsers([admin, agent]);
      const del = vi.spyOn(api, "delete");
      renderWithQueryClient(<UsersPage />);
      await screen.findByText(agent.email);

      fireEvent.click(screen.getByRole("button", { name: `Delete ${agent.name}` }));
      await screen.findByRole("alertdialog", { name: "Delete user?" });
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      expect(del).not.toHaveBeenCalled();
      expect(screen.getByRole("cell", { name: agent.email })).toBeInTheDocument();
    });
  });
});
