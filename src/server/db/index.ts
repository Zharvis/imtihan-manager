import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import pg from "pg";
import { env } from "../env.js";
import { reportError } from "../report-error.js";
import * as schema from "./schema.js";

/** Any Postgres driver: node-postgres in the app, PGlite in tests. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  // Fail a request rather than hang it while the database is unreachable.
  connectionTimeoutMillis: 5000,
});

// An idle connection that drops, as in a database restart, would otherwise
// crash the process. The pool opens a new one for the next query.
pool.on("error", (error) => reportError(error, "database connection"));

export const db: Database = drizzle(pool, { schema });
