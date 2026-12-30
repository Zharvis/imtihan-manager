import { expect, test, type Page } from "@playwright/test";
import { createInvitation, guestPage } from "./helpers.js";

/** Google itself isn't tested: this answers in its place. */
async function stubGoogle(page: Page) {
  await page.route("https://accounts.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>Google</h1>" }),
  );
}

test("the sign-in and invitation pages lead to Google", async ({
  page,
  browser,
}) => {
  const link = await createInvitation(
    page,
    "google.guest@example.com",
    "Sınav görevlisi",
  );
  const guest = await guestPage(browser);
  await stubGoogle(guest);
  for (const url of ["/login", link]) {
    await guest.goto(url);
    await guest.getByRole("button", { name: "Google ile devam et" }).click();
    await expect(guest.getByRole("heading", { name: "Google" })).toBeVisible();
    await expect(guest).toHaveURL(/client_id=e2e-client-id/);
  }
  await guest.context().close();
});

test("a failed Google sign-in says why", async ({ browser }) => {
  const guest = await guestPage(browser);
  await guest.goto("/login?error=account_not_linked");
  await expect(guest.getByRole("alert")).toContainText("hesap zaten var");
  await guest.goto("/login?error=constructor");
  await expect(guest.getByRole("alert")).toContainText("ters gitti");
  await guest.context().close();
});

test("a member can connect Google on the members page", async ({ page }) => {
  await stubGoogle(page);
  await page.goto("/members");
  await page.getByRole("button", { name: "Google hesabını bağla" }).click();
  await expect(page.getByRole("heading", { name: "Google" })).toBeVisible();
});
