import { defineConfig } from "@playwright/test";

import config from "./playwright.config";

const port = process.env.PLAYWRIGHT_STATIC_PORT ?? "8082";
const baseURL = `http://localhost:${port}`;
const previewURL = `${baseURL}/api/link-previews`;

export default defineConfig({
  ...config,
  outputDir: "./output/playwright-static-results",
  reporter: [
    ["line"],
    [
      "json",
      {
        outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE ?? "output/logs/static-playwright.json",
      },
    ],
  ],
  use: { ...config.use, baseURL, timezoneId: "Asia/Seoul", trace: "retain-on-failure" },
  workers: 4,
  webServer: {
    command:
      "bunx expo export --platform web --max-workers 2 --clear && bun tests/e2e/support/serve-static.mts",
    env: {
      CI: "1",
      EXPO_PUBLIC_API_BASE_URL: "http://127.0.0.1:18145",
      EXPO_PUBLIC_LINK_PREVIEW_URL: previewURL,
      PLAYWRIGHT_STATIC_PORT: port,
    },
    stdout: "pipe",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 360_000,
  },
});
