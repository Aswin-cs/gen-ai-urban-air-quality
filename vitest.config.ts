import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/vitest.setup.ts"],
    include: ["tests/**/*.spec.{ts,tsx}"],
    globals: true,
    css: false,
    coverage: {
      provider: "v8",
      reporter: ["text", "text-summary", "json-summary", "html"],
      reportsDirectory: "./coverage",
      include: [
        "components/**/*.{ts,tsx}",
        "hooks/**/*.{ts,tsx}",
        "app/**/*.{ts,tsx}",
        "lib/**/*.{ts,tsx}",
      ],
      exclude: [
        "**/*.d.ts", // TypeScript declaration files
        "types/**", // Type-only definitions
        "app/api/**", // Server API route handlers covered by node:test
        "lib/mongodb.ts", // Server-only DB connection covered by node:test
        "lib/auth.ts", // Server-only NextAuth config covered by node:test
        "lib/apiAuth.ts", // Server-only API auth helper covered by node:test
        "lib/apiHandler.ts", // Server-only API handler wrapper covered by node:test
        "lib/env.ts", // Server-only env validation covered by node:test
        "lib/rateLimit.ts", // Server-only rate limiter covered by node:test
        "lib/cpcb.ts", // Server-only CPCB client covered by node:test
        "lib/airQualityService.ts", // Server-only AQ service covered by node:test
        "lib/autoUpdatePlan.ts", // Server-only auto-update covered by node:test
        "lib/chatPromptService.ts", // Server-only chat prompt builder covered by node:test
        "lib/chatService.ts", // Server-only chat service covered by node:test
        "lib/planGeneration.ts", // Server-only plan generator covered by node:test
        "lib/planService.ts", // Server-only plan service covered by node:test
        "lib/tripPlanRepository.ts", // Server-only Mongo repository covered by node:test
        "lib/tripPlanService.ts", // Server-only trip plan service covered by node:test
        "lib/userService.ts", // Server-only user service covered by node:test
        "lib/gemini.ts", // Server-only Gemini facade covered by node:test
        "lib/gemini/**", // Server-only Gemini modules covered by node:test
      ],
      thresholds: {
        lines: 62,
        functions: 79,
        branches: 81,
      },
    },
  },
});
