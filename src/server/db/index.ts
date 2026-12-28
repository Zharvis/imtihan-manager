import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import pg from "pg";
import { env } from "../env.js";
import * as schema from "./schema.js";

/** Any Postgres driver: node-postgres in the app, PGlite in tests. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
});

export const db: Database = drizzle(pool, { schema });
