import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  workers: 1,
  use: {
    baseURL: process.env.TEST_BASE_URL ?? "http://127.0.0.1:3100",
    ...(process.env.CHROME_PATH
      ? { launchOptions: { executablePath: process.env.CHROME_PATH } }
      : {}),
  },
  webServer: process.env.TEST_BASE_URL
    ? undefined
    : {
        command: "PORT=3100 node scripts/static-server.mjs",
        url: "http://127.0.0.1:3100",
        reuseExistingServer: !process.env.CI,
      },
});
