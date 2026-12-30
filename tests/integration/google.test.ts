import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { account, user } from "../../src/server/db/schema.js";
import { INVITATION_STATE_KEY } from "../../src/shared/invitation.js";
import {
  cookieFrom,
  createTestApp,
  origin,
  type TestApp,
} from "../helpers/test-db.js";

let app: TestApp;
let owner: Awaited<ReturnType<TestApp["createOrgWithOwner"]>>;

beforeAll(async () => {
  app = await createTestApp();
  owner = await app.createOrgWithOwner("Acme");
}, 30_000);

afterEach(() => vi.unstubAllGlobals());
afterAll(() => app?.close());

async function invite(email: string): Promise<string> {
  const res = await app.request("POST", "/api/auth/organization/invite-member", {
    cookie: owner.cookie,
    body: { email, role: "member" },
  });
  expect(res.status).toBe(200);
  return (await res.json()).id;
}

/** Stands in for Google's token endpoint. */
function stubGoogle(email: string, sub: string) {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = {
    sub,
    email,
    email_verified: true,
    name: "Google user",
    picture: "https://example.com/me.png",
  };
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    expect(url).toBe("https://oauth2.googleapis.com/token");
    return Response.json({
      access_token: "google-access",
      refresh_token: "google-refresh",
      id_token: `${encode({ alg: "RS256" })}.${encode(claims)}.signature`,
      expires_in: 3600,
      token_type: "Bearer",
    });
  });
}

/** Goes to Google and back, and returns the app's final redirect. */
async function useGoogle(
  { email, sub = email }: { email: string; sub?: string },
  { invitationId, cookie }: { invitationId?: string; cookie?: string } = {},
) {
  stubGoogle(email, sub);
  const start = await app.request(
    "POST",
    cookie ? "/api/auth/link-social" : "/api/auth/sign-in/social",
    {
      cookie,
      body: {
        provider: "google",
        callbackURL: "/done",
        errorCallbackURL: "/failed",
        additionalData: invitationId && { [INVITATION_STATE_KEY]: invitationId },
      },
    },
  );
  expect(start.status).toBe(200);
  const google = new URL((await start.json()).url);
  expect(google.origin).toBe("https://accounts.google.com");
  expect(google.searchParams.get("redirect_uri")).toBe(
    `${origin}/api/auth/callback/google`,
  );
  const state = google.searchParams.get("state")!;
  const res = await app.request(
    "GET",
    `/api/auth/callback/google?${new URLSearchParams({ code: "code", state })}`,
    { cookie: [cookie, cookieFrom(start)].filter(Boolean).join("; ") },
  );
  expect(res.status).toBe(302);
  const location = new URL(res.headers.get("location")!, origin);
  return {
    path: location.pathname,
    error: location.searchParams.get("error"),
    cookie: cookieFrom(res),
  };
}

const findUsers = (email: string) =>
  app.db.select().from(user).where(eq(user.email, email));

const findGoogleAccounts = (accountId: string) =>
  app.db.select().from(account).where(eq(account.accountId, accountId));

test("an invited person joins with Google, then signs in with it", async () => {
  const email = "google.invited@example.com";
  const invitationId = await invite(email);
  const joined = await useGoogle({ email }, { invitationId });
  expect(joined).toMatchObject({ path: "/done", error: null });

  const accepted = await app.request(
    "POST",
    "/api/auth/organization/accept-invitation",
    { cookie: joined.cookie, body: { invitationId } },
  );
  expect(accepted.status).toBe(200);

  const again = await useGoogle({ email });
  expect(again).toMatchObject({ path: "/done", error: null });
  expect(
    (await app.request("GET", "/api/me", { cookie: again.cookie })).status,
  ).toBe(200);

  expect(await findUsers(email)).toMatchObject([{ image: null }]);
  expect(await findGoogleAccounts(email)).toMatchObject([
    { accessToken: null, refreshToken: null, idToken: null },
  ]);
});

test("rejects Google sign-up without a matching invitation", async () => {
  const uninvited = "google.stranger@example.com";
  const guessed = "google.guessed@example.com";
  await invite(guessed);
  const otherId = await invite("google.other@example.com");

  for (const [email, invitationId] of [
    [uninvited, undefined],
    [guessed, undefined],
    [guessed, otherId],
  ] as const) {
    expect(await useGoogle({ email }, { invitationId })).toMatchObject({
      path: "/failed",
      error: "INVITATION_REQUIRED",
    });
    expect(await findUsers(email)).toHaveLength(0);
  }
});

test("a matching email alone doesn't open an existing account", async () => {
  const examiner = await app.addMember(owner.organizationId);
  // An invitation doesn't get around it either.
  const other = await app.createOrgWithOwner("Globex");
  const res = await app.request("POST", "/api/auth/organization/invite-member", {
    cookie: other.cookie,
    body: { email: examiner.email, role: "member" },
  });
  const invitationId = (await res.json()).id;
  for (const options of [{}, { invitationId }]) {
    expect(await useGoogle({ email: examiner.email }, options)).toMatchObject({
      path: "/failed",
      error: "account_not_linked",
    });
  }
  expect(await findGoogleAccounts(examiner.email)).toHaveLength(0);
});

test("a signed-in user links their Google account, with the same email", async () => {
  const { email, cookie, userId } = await app.addMember(owner.organizationId);
  expect(
    await useGoogle({ email: "someone.else@example.com" }, { cookie }),
  ).toMatchObject({ path: "/failed", error: "email_does_not_match" });

  expect(await useGoogle({ email }, { cookie })).toMatchObject({
    path: "/done",
    error: null,
  });
  expect(await findGoogleAccounts(email)).toMatchObject([
    { userId, accessToken: null, refreshToken: null, idToken: null },
  ]);
  const signedIn = await useGoogle({ email });
  expect(signedIn.error).toBeNull();
  expect(
    (await app.request("GET", "/api/me", { cookie: signedIn.cookie })).status,
  ).toBe(200);

  // The address may be given to someone new, with another Google account.
  expect(await useGoogle({ email, sub: "another-person" })).toMatchObject({
    path: "/failed",
    error: "account_not_linked",
  });
});

test("tells the sign-in page that Google is available", async () => {
  const res = await app.request("GET", "/api/sign-in-methods");
  expect(await res.json()).toEqual({ google: true });
});
