try {
  process.loadEnvFile();
} catch {
  // CI sets the variables itself.
}

export const agent = !!process.env.E2E_AGENT;
export const suite = agent ? "agent" : "main";

// The two suites can run at the same time, so they share no folder, port or
// database.
export const distDir = `dist/e2e-${suite}`;
export const storageState = `playwright/.auth/${suite}.json`;
const port = String(Number(process.env.E2E_PORT ?? 3100) + (agent ? 1 : 0));
export const baseURL = `http://localhost:${port}`;

const database = new URL(process.env.DATABASE_URL!);
// The web server's scripts inherit the suffixed URL and load this file again.
const suffix = port === "3100" ? "_e2e" : `_e2e_${port}`;
if (!database.pathname.endsWith(suffix)) database.pathname += suffix;

/** Environment for the server under test, on a database of its own. */
export const serverEnv = {
  NODE_ENV: "production",
  PORT: new URL(baseURL).port,
  DIST_DIR: distDir,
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
export const runOwner = { email: "run@example.com", org: "Soylent" };
export const editorOwner = { email: "editor@example.com", org: "Vandelay" };
export const outsider = { email: "outsider@example.com", org: "Initech" };
