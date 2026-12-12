import { createAuthClient } from "better-auth/react";
import { adminClient } from "better-auth/client/plugins";

// No baseURL: the client runs on the same origin as the API (Vite proxies /api),
// and Better Auth's default base path is /api/auth.
// adminClient() adds the user's `role` to the session type.
export const authClient = createAuthClient({
  plugins: [adminClient()],
});
