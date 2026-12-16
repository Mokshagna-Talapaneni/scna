import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3105";
// Dedicated synthetic database on the local Compose PostgreSQL instance.
const database = "postgresql://postgres:password123@127.0.0.1:5555/scna_e2e";
process.env.DATABASE_URL = database;
process.env.DATABASE_URL_POOLED = database;

export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  timeout: 90_000,
  use: { baseURL, viewport: { width: 390, height: 844 } },
  webServer: {
    command: "npx prisma generate && npx prisma migrate deploy && npm run dev -- --hostname 127.0.0.1 --port 3105",
    url: baseURL,
    timeout: 180_000,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: database,
      DATABASE_URL_POOLED: database,
      AUTH_SECRET: "synthetic-local-browser-test-signing-key",
      VERCEL_ENV: "preview",
      BLOB_READ_WRITE_TOKEN: "",
      RESEND_API_KEY: "",
      TWILIO_ACCOUNT_SID: "",
      OPENAI_API_KEY: "",
    },
  },
});
