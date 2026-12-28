import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import type { Auth } from "./auth.js";
import type { Database } from "./db/index.js";
import { createItemRoutes } from "./routes/items.js";

interface AppOptions {
  auth: Auth;
  db: Database;
  /** Built client to serve, relative to the working directory. Vite serves it in dev. */
  clientDir?: string;
}

// Keep the calls chained: the RPC client infers its types from the result.
function createApiRoutes(auth: Auth, db: Database) {
  return new Hono()
    .get("/health", (c) => c.json({ ok: true }))
    .route("/items", createItemRoutes(auth, db));
}

export type AppType = ReturnType<typeof createApiRoutes>;

export function createApp({ auth, db, clientDir }: AppOptions) {
  const app = new Hono();

  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));
  app.route("/api", createApiRoutes(auth, db));

  // Unknown API and asset paths must 404 rather than fall through to index.html.
  app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

  if (clientDir) {
    app.use("*", serveStatic({ root: clientDir }));
    app.get("/assets/*", (c) => c.notFound());
    app.get("*", serveStatic({ root: clientDir, path: "index.html" }));
  }

  return app;
}
