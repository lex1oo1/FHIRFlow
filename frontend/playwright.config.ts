import fs from "fs";
import os from "os";
import path from "path";
import { defineConfig, devices } from "@playwright/test";

export const E2E_BACKEND_URL = "http://127.0.0.1:8100";
export const E2E_FRONTEND_URL = "http://127.0.0.1:3100";
export const E2E_ADMIN_TOKEN = "e2e-admin-secret";
export const E2E_REVALIDATION_SECRET = "e2e-reval-secret";

function resolveCachedChromiumExecutable(): string | undefined {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  const cacheDir =
    process.env.PLAYWRIGHT_BROWSERS_PATH ||
    path.join(os.homedir(), ".cache", "ms-playwright");
  if (!fs.existsSync(cacheDir)) return undefined;

  const entries = fs
    .readdirSync(cacheDir)
    .filter((name) => name.startsWith("chromium-"))
    .sort()
    .reverse();

  for (const dir of entries) {
    const candidate = path.join(cacheDir, dir, "chrome-linux64", "chrome");
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

const executablePath = resolveCachedChromiumExecutable();

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: E2E_FRONTEND_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command:
        "rm -f /tmp/rehabridge-e2e.db && cd ../backend && uv run uvicorn app.main:app --host 127.0.0.1 --port 8100",
      url: `${E2E_BACKEND_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        MOCK_LLM: "true",
        DATABASE_URL: "sqlite+aiosqlite:////tmp/rehabridge-e2e.db",
        CORS_ORIGINS: `${E2E_FRONTEND_URL},http://localhost:3100`,
        ADMIN_API_TOKEN: E2E_ADMIN_TOKEN,
        NO_PROXY: "127.0.0.1,localhost",
      },
    },
    {
      command: "bunx next dev -H 127.0.0.1 -p 3100",
      url: `${E2E_FRONTEND_URL}/docs`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        INTERNAL_API_URL: E2E_BACKEND_URL,
        NEXT_PUBLIC_API_URL: E2E_BACKEND_URL,
        REVALIDATION_SECRET: E2E_REVALIDATION_SECRET,
        ADMIN_API_TOKEN: E2E_ADMIN_TOKEN,
        NO_PROXY: "127.0.0.1,localhost",
      },
    },
  ],
});
