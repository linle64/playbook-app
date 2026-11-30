import { defineConfig, devices } from "@playwright/test";

const MOCK_PORT = 54329;
const APP_PORT = 3100;

/**
 * End-to-end tests run against the in-memory Supabase + Gemini mock, so they
 * need no Supabase project and no AI key. Uses the locally installed Chrome (no browser download).
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "mobile-375", use: { ...devices["iPhone SE"], defaultBrowserType: "chromium", channel: "chrome" } },
    { name: "desktop", use: { viewport: { width: 1280, height: 900 } } },
  ],
  webServer: [
    {
      command: `MOCK_SUPABASE_PORT=${MOCK_PORT} MOCK_REQUIRE_CAPTCHA=1 node tests/e2e/mock-supabase.mjs`,
      port: MOCK_PORT,
      reuseExistingServer: false,
    },
    {
      command: `next dev --port ${APP_PORT}`,
      port: APP_PORT,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "mock-publishable-key",
        GEMINI_API_KEY: "mock-gemini-key",
        SUPABASE_SERVICE_ROLE_KEY: "mock-service-key",
        GEMINI_BASE_URL: `http://127.0.0.1:${MOCK_PORT}`,
        // Cloudflare's public test site key: always passes, without showing a challenge.
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000BB",
      },
    },
  ],
});
