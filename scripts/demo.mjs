#!/usr/bin/env node
// Runs Playbook locally with NO accounts: an in-memory stand-in for Supabase
// (auth, Postgres, RLS-style per-user scoping) and for the Gemini API
// (tests/e2e/mock-supabase.mjs), plus `next dev` pointed at it.
// Data lives in memory and is gone when you stop it. Email codes: any address, code 123456.
//
//   npm run demo   →  http://localhost:3000
import { spawn } from "node:child_process";

const MOCK_PORT = process.env.MOCK_SUPABASE_PORT ?? "54329";
const APP_PORT = process.env.PORT ?? "3000";
const mockUrl = `http://127.0.0.1:${MOCK_PORT}`;

const mock = spawn(process.execPath, ["tests/e2e/mock-supabase.mjs"], {
  stdio: "inherit",
  env: { ...process.env, MOCK_SUPABASE_PORT: MOCK_PORT },
});

// Explicit values win over anything in .env.local, so the demo never touches real services.
const app = spawn("npx", ["next", "dev", "--port", APP_PORT], {
  stdio: "inherit",
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: mockUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local-demo",
    SUPABASE_SERVICE_ROLE_KEY: "mock-service-key",
    GEMINI_API_KEY: "local-demo",
    GEMINI_BASE_URL: mockUrl,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: "",
    VAPID_PRIVATE_KEY: "",
    CRON_SECRET: "",
    RESEND_API_KEY: "",
    ADMIN_EMAILS: "",
  },
});

console.log(`\nPlaybook demo: http://localhost:${APP_PORT}  (mock backend on ${mockUrl}; sign-in code: 123456)\n`);
const stop = () => {
  mock.kill();
  app.kill();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
app.on("exit", stop);
mock.on("exit", stop);
