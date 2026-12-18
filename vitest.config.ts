import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: [
      "src/**/*.test.ts",
      "amplify/**/*.test.ts",
      "tests/security/*.spec.ts",
    ],
  },
});
