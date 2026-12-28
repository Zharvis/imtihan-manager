import { z } from "zod";

// Load .env locally if present; ignore in Dokploy/prod where env vars are injected
try {
  process.loadEnvFile();
} catch {
  // No .env file found, rely on process.env
}

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  // Blank counts as unset, as hosting panels often pass empty variables.
  ERROR_WEBHOOK_URL: z
    .union([z.literal("").transform(() => undefined), z.url()])
    .optional(),
});

export const env = envSchema.parse(process.env);
