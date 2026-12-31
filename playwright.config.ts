import { defineConfig } from "@playwright/test";
const external = process.env.PREVIEW_URL;
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  timeout: 45000,
  use: {
    baseURL: external ?? "http://127.0.0.1:4321",
    channel: process.env.CHROME_CHANNEL || undefined,
    viewport: { width: 1440, height: 900 },
  },
  webServer: external
    ? undefined
    : {
        command: "npm run preview -- --host 127.0.0.1 --port 4321",
        url: "http://127.0.0.1:4321",
        reuseExistingServer: !process.env.CI,
      },
});
