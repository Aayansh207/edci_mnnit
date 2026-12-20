import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3030";

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "admin-preview.spec.mjs",
  timeout: 45_000,
  use: {
    baseURL,
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run preview:admin",
    url: baseURL + "/admin-preview/students",
    timeout: 120_000,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
