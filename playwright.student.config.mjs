import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3031";

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "student-openings.spec.mjs",
  outputDir: "test-results/student-openings",
  timeout: 60_000,
  use: {
    baseURL,
    browserName: "chromium",
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  },
  webServer: {
    command: "next dev tests/fixtures/student-openings -H 127.0.0.1 -p 3031",
    url: baseURL + "/student/openings",
    timeout: 150_000,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  },
});
