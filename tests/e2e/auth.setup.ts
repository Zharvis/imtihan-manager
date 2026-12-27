import { expect, test as setup } from "@playwright/test";

const user = {
  name: "E2E User",
  email: "e2e@example.com",
  password: "e2e-password-123",
};

// The user persists in the local database, so sign in first and sign up only once.
setup("authenticate", async ({ request, baseURL }) => {
  const headers = { origin: baseURL! };
  let res = await request.post("/api/auth/sign-in/email", {
    headers,
    data: { email: user.email, password: user.password },
  });
  if (res.status() === 401) {
    res = await request.post("/api/auth/sign-up/email", { headers, data: user });
  }
  expect(res.ok()).toBe(true);
  await request.storageState({ path: "playwright/.auth/user.json" });
});
