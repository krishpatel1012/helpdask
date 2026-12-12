import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

// Roles: "admin" manages users (all admin plugin permissions); "agent" handles
// tickets and has no user-management permissions.
export const ac = createAccessControl(defaultStatements);

export const roles = {
  admin: ac.newRole(adminAc.statements),
  agent: ac.newRole({ user: [], session: [] }),
};

export type Role = keyof typeof roles;
