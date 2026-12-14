import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.ts";

// Component tests. Reuses vite.config.ts (React plugin, @/ alias).
// Run: bun run --filter client test (Vitest needs Bun here; Node 20.18 is too old).
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "happy-dom",
      setupFiles: ["./src/test/setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
      // Undo vi.spyOn mocks before each test.
      restoreMocks: true,
    },
  }),
);
