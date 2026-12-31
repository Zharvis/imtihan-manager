// Runs the app on a throwaway database filled by `pnpm db:seed`, to look at pages
// without touching the development database. See "Look at a page" in README.md.
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium, type Page } from "@playwright/test";
import pg from "pg";
import { createServer } from "vite";

const CLIENT = "http://localhost:5208";
const API_PORT = "3108";
const ADMIN = { email: "admin@example.com", password: "test-admin-123" };

const { values: options, positionals: paths } = parseArgs({
  allowPositionals: true,
  options: {
    width: { type: "string", default: "1280" },
    theme: { type: "string", default: "light" },
    out: { type: "string", default: "test-results/sample" },
  },
});

process.loadEnvFile();
const database = new URL(process.env.DATABASE_URL!);
if (!["localhost", "127.0.0.1", "[::1]"].includes(database.hostname)) {
  throw new Error("The sample app only runs against a local database");
}
const adminUrl = new URL(database);
adminUrl.pathname = "/postgres";
database.pathname += "_sample";
const databaseName = pg.escapeIdentifier(database.pathname.slice(1));

const env = {
  ...process.env,
  NODE_ENV: "development",
  DATABASE_URL: database.href,
  PORT: API_PORT,
  BETTER_AUTH_URL: CLIENT,
};
const tsx = (file: string) => ["--import", "tsx", file];

async function query(...statements: string[]) {
  const client = new pg.Client({ connectionString: adminUrl.href });
  await client.connect();
  try {
    for (const statement of statements) await client.query(statement);
  } finally {
    await client.end();
  }
}

const isUp = (url: string) =>
  fetch(url).then(
    (res) => res.ok,
    () => false,
  );

/** Starts everything and returns what stops it and deletes the database. */
async function start() {
  await query(
    `DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`,
    `CREATE DATABASE ${databaseName}`,
  );
  for (const file of ["src/server/migrate.ts", "src/server/seed.ts"]) {
    execFileSync(process.execPath, tsx(file), { env, stdio: "inherit" });
  }

  const server = spawn(process.execPath, tsx("src/server/index.ts"), {
    env,
    stdio: "inherit",
    // Ctrl+C reaches only this script, which then stops the server itself.
    detached: true,
  });
  process.env.API_PORT = API_PORT;
  const client = await createServer({
    // Beside the cache of `pnpm dev`, which may be running.
    cacheDir: "node_modules/.vite-sample",
    // Its button would cover part of the page.
    devtools: false,
    server: { port: 5208, strictPort: true },
  });

  const stop = async () => {
    await client.close();
    if (server.exitCode === null) {
      const exited = new Promise((resolve) => server.once("exit", resolve));
      server.kill();
      await exited;
    }
    await query(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`);
  };
  try {
    await client.listen();
    for (let tries = 0; !(await isUp(`${CLIENT}/api/health`)); tries++) {
      if (tries === 60 || server.exitCode !== null) {
        throw new Error("The server didn't start");
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  } catch (error) {
    await stop();
    throw error;
  }
  return stop;
}

/** Fills in `:id` with the first row of its list, `:draft` with the first draft. */
async function resolvePath(page: Page, path: string) {
  const match = /^(.*)\/:(\w+)/.exec(path);
  if (!match) return path;
  const [placeholder, list, wanted] = match as unknown as [string, string, string];
  const api = list === "/questions/sets" ? "/question-sets" : list;
  const res = await page.request.get(`/api${api}`);
  if (!res.ok()) throw new Error(`Can't fill in ${path}: ${await res.text()}`);
  const rows: { id: string; status?: string }[] = await res.json();
  const row =
    wanted === "id" ? rows[0] : rows.find(({ status }) => status === wanted);
  if (!row) throw new Error(`Nothing in the sample data for ${path}`);
  return path.replace(placeholder, `${list}/${row.id}`);
}

async function shoot() {
  mkdirSync(options.out, { recursive: true });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ baseURL: CLIENT });
    const page = await context.newPage();
    page.on("pageerror", (error) => console.error("Page error:", error.message));
    const signIn = await page.request.post("/api/auth/sign-in/email", {
      data: ADMIN,
      headers: { origin: CLIENT },
    });
    if (!signIn.ok()) throw new Error(`Can't sign in: ${await signIn.text()}`);

    for (const theme of options.theme.split(",")) {
      await page.goto("/");
      await page.evaluate((value) => localStorage.setItem("theme", value), theme);
      for (const path of paths) {
        const url = await resolvePath(page, path);
        for (const width of options.width.split(",").map(Number)) {
          await page.setViewportSize({ width, height: 900 });
          await page.goto(url);
          await page.locator("main").waitFor();
          await page.waitForLoadState("networkidle");
          const name = path.replace(/\W+/g, "-").replace(/^-|-$/g, "") || "home";
          const file = `${options.out}/${name}-${width}-${theme}.png`;
          await page.screenshot({ path: file, fullPage: true });
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          );
          console.log(file, overflow > 0 ? `(scrolls sideways by ${overflow}px)` : "");
        }
      }
    }
  } finally {
    await browser.close();
  }
}

if (paths.length > 0 && (await isUp(`${CLIENT}/api/health`))) {
  // Already running from another terminal, which also stops it.
  await shoot();
} else {
  // Also ends the screenshots early, so the server never outlives this script.
  const interrupted = new Promise<void>((resolve) => {
    process.once("SIGINT", resolve);
    process.once("SIGTERM", resolve);
  });
  const stop = await start();
  try {
    if (paths.length > 0) {
      await Promise.race([shoot(), interrupted]);
    } else {
      console.log(`Open ${CLIENT}. Ctrl+C stops it and deletes its database.`);
      await interrupted;
    }
  } finally {
    await stop();
  }
  process.exit();
}
