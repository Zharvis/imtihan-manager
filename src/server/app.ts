import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import type { Auth } from "./auth.js";

interface AppOptions {
  auth: Auth;
  /** Built client to serve, relative to the working directory. Vite serves it in dev. */
  clientDir?: string;
}

export function createApp({ auth, clientDir }: AppOptions) {
  const app = new Hono();

  app.get("/api/health", (c) => c.json({ status: "ok" }));
  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  // Unknown API and asset paths must 404 rather than fall through to index.html.
  app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

  if (clientDir) {
    app.use("*", serveStatic({ root: clientDir }));
    app.get("/assets/*", (c) => c.notFound());
    app.get("*", serveStatic({ root: clientDir, path: "index.html" }));
  }

  return app;
}
