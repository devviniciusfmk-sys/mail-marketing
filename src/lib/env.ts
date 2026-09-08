// Centralized env access with zod validation. Fails fast at runtime if required
// vars are missing. Keys here are the contract (see docs/CONTRACT-SUMMARY.md and
// .env.example); do not rename without updating both.
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  APP_URL: z.string().default("http://localhost:3000"),
  PORT: z.string().default("3000"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SESSION_SECRET: z.string().min(1, "SESSION_SECRET is required"),
  ADMIN_EMAIL: z.string().default(""),
  ADMIN_PASSWORD: z.string().default(""),
  SMTP_HOST: z.string().min(1, "SMTP_HOST is required"),
  SMTP_PORT: z.string().default("587"),
  SMTP_USER: z.string().min(1, "SMTP_USER is required"),
  SMTP_PASS: z.string().min(1, "SMTP_PASS is required"),
  SMTP_SECURE: z.string().default("starttls"),
  SMTP_FROM_NAME: z.string().default(""),
  SMTP_FROM_EMAIL: z.string().min(1, "SMTP_FROM_EMAIL is required"),
  SEND_RATE_PER_MINUTE: z.string().default("60"),
  SEND_MAX_ATTEMPTS: z.string().default("3"),
  SEND_RETRY_BACKOFF_SECONDS: z.string().default("60"),
  SMTP_MAX_CONNECTIONS: z.string().default("2"),
});

function buildEnv() {
  const result = schema.safeParse(process.env);
  if (result.success) return result.data;

  // During `next build` the runtime env vars may not be present — skip strict
  // validation so the build can succeed; validation will run and fail fast on
  // server startup if any required var is missing.
  if (process.env.NEXT_PHASE === "phase-production-build") {
    return schema.parse({
      ...process.env,
      DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://build-placeholder/build",
      SESSION_SECRET: process.env.SESSION_SECRET ?? "build-only-placeholder-min-32-chars!!",
      SMTP_HOST: process.env.SMTP_HOST ?? "build.placeholder.local",
      SMTP_USER: process.env.SMTP_USER ?? "build-placeholder",
      SMTP_PASS: process.env.SMTP_PASS ?? "build-placeholder",
      SMTP_FROM_EMAIL: process.env.SMTP_FROM_EMAIL ?? "build@placeholder.local",
    });
  }

  const missing = result.error.issues
    .map((i) => `  ${String(i.path[0])}: ${i.message}`)
    .join("\n");
  throw new Error(
    `[env] Missing or invalid environment variables:\n${missing}\n\nAdd them to your .env file.`,
  );
}

export const env = buildEnv();
