// Runs the app on a throwaway database filled by `pnpm db:seed`, to look at pages
// without touching the development database. See "Look at a page" in README.md.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import { connect } from "node:net";
import { parseArgs } from "node:util";
import { chromium, type Page } from "@playwright/test";
import pg from "pg";
import { createServer, type ViteDevServer } from "vite";

const CLIENT = "http://localhost:5208";
const API_PORT = "3108";
const ADMIN = { email: "admin@example.com", password: "test-admin-123" };

const { values: options, positionals: paths } = parseArgs({
  allowPositionals: true,
  options: {
    width: { type: "string", default: "1280" },
    theme: { type: "string", default: "light" },
    out: { type: "string", default: "test-results/sample" },
    click: { type: "string", multiple: true, default: [] },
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

const isTaken = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, "localhost");
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });

let client: ViteDevServer | undefined;
let server: ChildProcess | undefined;
let hasDatabase = false;

async function start() {
  // First, because its port also keeps a second run away from the database.
  process.env.API_PORT = API_PORT;
  const listeners = process.listeners("SIGTERM");
  client = await createServer({
    // Beside the cache of `pnpm dev`, which may be running.
    cacheDir: "node_modules/.vite-sample",
    // Its button would cover part of the page.
    devtools: false,
    server: { port: 5208, strictPort: true },
  });
  await client.listen();
  // Vite's own handler would end this script before it has cleaned up.
  for (const listener of process.listeners("SIGTERM")) {
    if (!listeners.includes(listener)) process.off("SIGTERM", listener);
  }
  if (await isTaken(Number(API_PORT))) {
    throw new Error(`Port ${API_PORT} is taken, perhaps by an earlier run`);
  }

  hasDatabase = true;
  await query(
    `DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`,
    `CREATE DATABASE ${databaseName}`,
  );
  for (const file of ["src/server/migrate.ts", "src/server/seed.ts"]) {
    execFileSync(process.execPath, tsx(file), { env, stdio: "inherit" });
  }

  server = spawn(process.execPath, tsx("src/server/index.ts"), {
    env,
    stdio: "inherit",
    // Ctrl+C reaches only this script, which then stops the server itself.
    detached: true,
  });
  for (let tries = 0; !(await isUp(`${CLIENT}/api/health`)); tries++) {
    if (tries === 60 || server.exitCode !== null) {
      throw new Error("The server didn't start");
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

/** Stops what has started, and deletes the database. */
async function stop() {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = new Promise((resolve) => server!.once("exit", resolve));
    server.kill();
    await exited;
  }
  if (hasDatabase) {
    await query(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`);
  }
  await client?.close();
}

/** The lists that the API names differently from the page. */
const LISTS: Record<string, string> = {
  "/questions/sets": "/question-sets",
  "/results": "/attempts?status=finished",
};

/** Fills in `:id` with the first row of its list, `:draft` with the first draft. */
async function resolvePath(page: Page, path: string) {
  const match = /^(.*)\/:(\w+)/.exec(path);
  if (!match) return path;
  const [placeholder, list, wanted] = match as unknown as [string, string, string];
  const res = await page.request.get(`/api${LISTS[list] ?? list}`);
  if (!res.ok()) throw new Error(`Can't fill in ${path}: ${await res.text()}`);
  const rows: { id: string; status?: string }[] = await res.json();
  const row =
    wanted === "id" ? rows[0] : rows.find(({ status }) => status === wanted);
  if (!row) throw new Error(`Nothing in the sample data for ${path}`);
  return path.replace(placeholder, `${list}/${row.id}`);
}

const CLICKABLE = [
  "button",
  "switch",
  "checkbox",
  "radio",
  "tab",
  "menuitem",
  "combobox",
  "option",
  "link",
] as const;

/** Presses the first control on the page with exactly this name. */
async function click(page: Page, name: string) {
  const [first, ...others] = CLICKABLE.map((role) =>
    page.getByRole(role, { name, exact: true }),
  );
  const control = others.reduce((all, other) => all.or(other), first!).first();
  await control.click({ timeout: 5000 }).catch((error: Error) => {
    throw new Error(`Can't click "${name}" on ${page.url()}: ${error.message}`);
  });
  await page.waitForLoadState("networkidle");
}

/** For a file name. Keeps Turkish letters. */
const slug = (text: string) =>
  text.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

async function shoot() {
  mkdirSync(options.out, { recursive: true });
  // Its own handlers would end this script before it has cleaned up.
  const browser = await chromium.launch({
    handleSIGINT: false,
    handleSIGTERM: false,
    handleSIGHUP: false,
  });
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
          for (const control of options.click) await click(page, control);
          const name = [slug(path) || "home", ...options.click.map(slug)].join("-");
          const file = `${options.out}/${name}-${width}-${theme}.png`;
          await page.screenshot({
            path: file,
            fullPage: true,
            // Shows what a click opened as it is once its transition is over.
            animations: "disabled",
          });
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
  console.log(`Using the app that already runs at ${CLIENT}`);
  await shoot();
} else {
  const interrupted = new Promise<void>((resolve) => {
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
      process.on(signal, () => resolve());
    }
  });
  try {
    // Never cut short, so that everything it started is known to `stop`.
    await start();
    if (paths.length > 0) {
      await Promise.race([shoot(), interrupted]);
    } else {
      console.log(`Open ${CLIENT}. Ctrl+C stops it and deletes its database.`);
      await interrupted;
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await stop();
  }
  process.exit();
}
