import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { auth } from "./auth.js";
import { db, pool } from "./db/index.js";
import { env } from "./env.js";

const app = createApp({
  auth,
  db,
  clientDir: env.NODE_ENV === "production" ? `${env.DIST_DIR ?? "dist"}/client` : undefined,
});

const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(`Server listening on http://localhost:${info.port}`);
});

// Finish in-flight requests before exiting on a redeploy.
function shutdown() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
