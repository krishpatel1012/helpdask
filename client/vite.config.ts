import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Fixed port for this project; fail instead of silently picking another one.
    port: 5180,
    strictPort: true,
    // Send /api requests to the Express server during development,
    // so the browser sees one origin and auth cookies just work.
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
});
