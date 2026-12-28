// Recreates the e2e database, so every run starts empty.
import pg from "pg";
import { serverEnv } from "./config.js";

const url = new URL(serverEnv.DATABASE_URL);
const name = pg.escapeIdentifier(url.pathname.slice(1));
url.pathname = "/postgres";

const client = new pg.Client({ connectionString: url.href });
await client.connect();
await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
await client.query(`CREATE DATABASE ${name}`);
await client.end();
