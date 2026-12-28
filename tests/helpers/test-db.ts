import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createApp } from "../../src/server/app.js";
import { createAuth } from "../../src/server/auth.js";
import * as schema from "../../src/server/db/schema.js";

export const origin = "http://localhost:5173";
export const password = "correct-horse-battery";

async function createTestDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return { db, close: () => client.close() };
}

/** The real app on an in-memory database, plus factories for users and orgs. */
export async function createTestApp() {
  const { db, close } = await createTestDb();
  const app = createApp({ auth: createAuth(db), db });
  const setupAuth = createAuth(db, { allowUninvitedSignUp: true });

  function request(
    method: string,
    path: string,
    options: { cookie?: string; body?: unknown; headers?: HeadersInit } = {},
  ) {
    const headers = new Headers(options.headers);
    headers.set("origin", origin);
    if (options.cookie) headers.set("cookie", options.cookie);
    if (options.body !== undefined) {
      headers.set("content-type", "application/json");
    }
    return app.request(`${origin}${path}`, {
      method,
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  }

  async function signIn(email: string) {
    const res = await request("POST", "/api/auth/sign-in/email", {
      body: { email, password },
    });
    if (!res.ok) throw new Error(`Sign-in failed: ${await res.text()}`);
    return cookieFrom(res);
  }

  async function createOrgWithOwner(name: string) {
    const slug = `${name.toLowerCase()}-${randomUUID().slice(0, 8)}`;
    const email = `owner@${slug}.example.com`;
    const { user } = await setupAuth.api.signUpEmail({
      body: { name: `${name} owner`, email, password },
    });
    const org = await setupAuth.api.createOrganization({
      body: { name, slug, userId: user.id },
    });
    return {
      organizationId: org!.id,
      userId: user.id,
      email,
      cookie: await signIn(email),
    };
  }

  /** Adds a new user to an organization, as an examiner unless told otherwise. */
  async function addMember(organizationId: string, role = "member") {
    const email = `${randomUUID()}@example.com`;
    const { user } = await setupAuth.api.signUpEmail({
      body: { name: `${role} user`, email, password },
    });
    await db.insert(schema.member).values({
      id: randomUUID(),
      userId: user.id,
      organizationId,
      role,
      createdAt: new Date(),
    });
    return { userId: user.id, email, cookie: await signIn(email) };
  }

  return { db, close, request, signIn, createOrgWithOwner, addMember };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;

export function cookieFrom(res: Response) {
  return res.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}
