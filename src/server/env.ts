import { z } from "zod";

// Load .env locally if present; ignore in Dokploy/prod where env vars are injected
try {
  process.loadEnvFile();
} catch {
  // No .env file found, rely on process.env
}

// Blank counts as unset, as hosting panels often pass empty variables.
const blank = z.literal("").transform(() => undefined);

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  /** Where the build is, if not in dist. Relative to the working directory. */
  DIST_DIR: z.union([blank, z.string()]).optional(),
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  ERROR_WEBHOOK_URL: z.union([blank, z.url()]).optional(),
  // Shown on the public privacy and terms pages.
  OPERATOR_NAME: z.union([blank, z.string()]).optional(),
  OPERATOR_EMAIL: z.union([blank, z.email()]).optional(),
  // Google sign-in is off without them.
  GOOGLE_CLIENT_ID: z.union([blank, z.string()]).optional(),
  GOOGLE_CLIENT_SECRET: z.union([blank, z.string()]).optional(),
}).refine((env) => !env.GOOGLE_CLIENT_ID === !env.GOOGLE_CLIENT_SECRET, {
  message: "Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither",
});

export const env = envSchema.parse(process.env);
