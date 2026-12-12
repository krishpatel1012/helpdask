import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Keep in sync with "paths" in tsconfig.json.
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
  server: {
    // Fixed port for this project; fail instead of silently picking another one.
    port: 5180,
    strictPort: true,
    // Send /api requests to the Express server during development,
    // so the browser sees one origin and auth cookies just work.
    // API_URL is set by playwright.config.ts to reach the test server.
    proxy: {
      "/api": process.env.API_URL ?? "http://localhost:3000",
    },
  },
});
