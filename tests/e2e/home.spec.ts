import { expect, test } from "@playwright/test";

test("loads the app with a signed-in session", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const session = await page.evaluate(() =>
    fetch("/api/auth/get-session").then((res) => res.json()),
  );
  expect(session.user.email).toBe("e2e@example.com");
});
