import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { sql } from "drizzle-orm";
import { googleEnabled, type Auth } from "./auth.js";
import type { Database } from "./db/index.js";
import { env } from "./env.js";
import { ApiError } from "./errors.js";
import { reportError } from "./report-error.js";
import { createAttemptRoutes } from "./routes/attempts.js";
import { createClassRoutes } from "./routes/classes.js";
import { createExamRoutes } from "./routes/exams.js";
import { createMeRoutes } from "./routes/me.js";
import { createMemberRoutes } from "./routes/members.js";
import { createPlaceRoutes } from "./routes/places.js";
import { createQuestionSetRoutes } from "./routes/question-sets.js";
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
    // The container's health check. It leaves the database out, so an outage
    // there doesn't get the app restarted as well.
    .get("/health", (c) => c.json({ ok: true }))
    // For uptime monitoring.
    .get("/ready", async (c) => {
      try {
        await db.execute(sql`select 1`);
        return c.json({ ok: true });
      } catch {
        return c.json({ ok: false }, 503);
      }
    })
    // What the sign-in pages offer. Needs no session.
    .get("/sign-in-methods", (c) => c.json({ google: googleEnabled }))
    // Who runs this server, for the public privacy and terms pages.
    .get("/operator", (c) =>
      c.json({
        name: env.OPERATOR_NAME ?? null,
        email: env.OPERATOR_EMAIL ?? null,
      }),
    )
    .route("/me", createMeRoutes(auth, db))
    .route("/members", createMemberRoutes(auth, db))
    .route("/classes", createClassRoutes(auth, db))
    .route("/students", createStudentRoutes(auth, db))
    .route("/places", createPlaceRoutes(auth, db))
    .route("/questions", createQuestionRoutes(auth, db))
    .route("/question-sets", createQuestionSetRoutes(auth, db))
    .route("/exams", createExamRoutes(auth, db))
    .route("/attempts", createAttemptRoutes(auth, db));
}

export type AppType = ReturnType<typeof createApiRoutes>;

export function createApp({ auth, db, clientDir }: AppOptions) {
  const app = new Hono();

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json({ error: error.code, detail: error.detail }, error.status);
    }
    if (error instanceof HTTPException) return error.getResponse();
    reportError(error, `${c.req.method} ${c.req.path}`);
    return c.json({ error: "internal" }, 500);
  });

  app.use(
    secureHeaders({
      xFrameOptions: "DENY",
      strictTransportSecurity: "max-age=31536000",
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:"],
        // Components position popups with inline styles.
        styleSrc: ["'self'", "'unsafe-inline'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    }),
  );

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
