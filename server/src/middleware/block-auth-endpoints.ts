import type { RequestHandler } from "express";

// Better Auth endpoints the app doesn't use and that would skip its own rules, so they are
// closed over HTTP (404). The server still calls the same functions through auth.api, which
// does not go through this middleware. Paths are relative to /api/auth.
// - impersonate-user / stop-impersonating: would let an admin act as another user, even as the
//   AI agent, which nobody may sign in as.
// - remove-user: deletes the user row for good; the app soft-deletes (DELETE /api/users/:id).
// - admin/update-user, update-user: change users without the app's checks (e.g. names shorter
//   than 3 characters, or empty); the admin edits users with PATCH /api/users/:id.
// The other admin endpoints (create-user, set-role, ban-user, ...) stay: Better Auth limits them
// to admins, and they keep the app's rules.
const BLOCKED_AUTH_PATHS = new Set([
  "/admin/impersonate-user",
  "/admin/stop-impersonating",
  "/admin/remove-user",
  "/admin/update-user",
  "/update-user",
]);

// "/Admin//remove-user/" and "/admin/remove%2Duser" are the same endpoint to Better Auth.
function normalize(path: string) {
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    // Malformed escapes: Better Auth won't route them either; check the path as it is.
  }
  return decoded.toLowerCase().replace(/\/{2,}/g, "/").replace(/\/+$/, "");
}

// Mount at /api/auth, before Better Auth's handler.
export const blockAuthEndpoints: RequestHandler = (req, res, next) => {
  if (BLOCKED_AUTH_PATHS.has(normalize(req.path))) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  next();
};
