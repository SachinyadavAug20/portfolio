import { defineConfig } from "vitest/config";

/* Kept separate from vite.config.ts on purpose: the Cloudflare plugin and the
   React/Tailwind pipeline are irrelevant to unit tests, and loading them here
   would slow every run down and couple tests to the deploy toolchain. */
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // tests touch module-level caches in src/lib — isolation matters
    isolate: true,
  },
});
