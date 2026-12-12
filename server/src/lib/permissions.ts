import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

// The values are what gets stored in the user.role column.
export enum Role {
  Admin = "admin", // manages users (all admin plugin permissions)
  Agent = "agent", // handles tickets; no user-management permissions
}

export const ac = createAccessControl(defaultStatements);

export const roles = {
  [Role.Admin]: ac.newRole(adminAc.statements),
  [Role.Agent]: ac.newRole({ user: [], session: [] }),
};
