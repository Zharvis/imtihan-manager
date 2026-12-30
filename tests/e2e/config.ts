export const baseURL = "http://localhost:3100";

try {
  process.loadEnvFile();
} catch {
  // CI sets the variables itself.
}

const database = new URL(process.env.DATABASE_URL!);
// The web server's scripts inherit the suffixed URL and load this file again.
if (!database.pathname.endsWith("_e2e")) database.pathname += "_e2e";

/** Environment for the server under test, on a database of its own. */
export const serverEnv = {
  NODE_ENV: "production",
  PORT: new URL(baseURL).port,
  DATABASE_URL: database.href,
  BETTER_AUTH_SECRET: "e2e-secret-that-is-at-least-32-characters",
  BETTER_AUTH_URL: baseURL,
  OPERATOR_NAME: "E2E Operator",
  OPERATOR_EMAIL: "operator@example.com",
  // Enough to show the buttons. The tests stop before Google.
  GOOGLE_CLIENT_ID: "e2e-client-id",
  GOOGLE_CLIENT_SECRET: "e2e-client-secret",
};

export const password = "e2e-password-123";
export const owner = { email: "owner@example.com", orgs: ["Acme", "Globex"] };
export const agentOwner = { email: "agent@example.com", org: "Umbrella" };
export const setsOwner = { email: "sets@example.com", org: "Hooli" };
export const screenOwner = { email: "screen@example.com", org: "Initrode" };
export const outsider = { email: "outsider@example.com", org: "Initech" };
