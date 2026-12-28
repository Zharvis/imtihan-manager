import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { Auth } from "./auth.js";
import type { Database } from "./db/index.js";
import { ApiError } from "./errors.js";
import { createAttemptRoutes } from "./routes/attempts.js";
import { createCategoryRoutes } from "./routes/categories.js";
import { createClassRoutes } from "./routes/classes.js";
import { createExamRoutes } from "./routes/exams.js";
import { createMeRoutes } from "./routes/me.js";
import { createQuestionRoutes } from "./routes/questions.js";
import { createStudentRoutes } from "./routes/students.js";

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
    .route("/me", createMeRoutes(auth, db))
    .route("/classes", createClassRoutes(auth, db))
    .route("/students", createStudentRoutes(auth, db))
    .route("/categories", createCategoryRoutes(auth, db))
    .route("/questions", createQuestionRoutes(auth, db))
    .route("/exams", createExamRoutes(auth, db))
    .route("/attempts", createAttemptRoutes(auth, db));
}

export type AppType = ReturnType<typeof createApiRoutes>;

export function createApp({ auth, db, clientDir }: AppOptions) {
  const app = new Hono();

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json({ error: error.code }, error.status);
    }
    if (error instanceof HTTPException) return error.getResponse();
    console.error(error);
    return c.json({ error: "internal" }, 500);
  });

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
