import { defineConfig, devices } from "@playwright/test";

const appUrl = "http://127.0.0.1:3120";
const mockUrl = "http://127.0.0.1:3121";
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: appUrl,
    trace: "retain-on-failure",
  },
  projects: [{
    name: "Mobile Chromium",
    use: { ...devices["iPhone 13"], browserName: "chromium" },
  }],
  webServer: [
    {
      command: "node e2e/supabase-mock.mjs",
      url: mockUrl + "/health",
      reuseExistingServer: false,
    },
    {
      command: npm + " run build -- --webpack && " + npm + " run start -- --hostname 127.0.0.1 --port 3120",
      cwd: process.cwd(),
      url: appUrl + "/login",
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: mockUrl,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-playwright-key",
        SUPABASE_SERVICE_ROLE_KEY: "local-playwright-service-key",
        NEXT_TELEMETRY_DISABLED: "1",
        VERCEL_ENV: process.env.DAHEIM_TEST_PREVIEW === "1" ? "preview" : "production",
      },
    },
  ],
});
