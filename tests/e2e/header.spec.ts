import { expect, test } from "@playwright/test";

test("the header and the tab show the app's name", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("banner")).toContainText("Imtihan Manager");
  await expect(page).toHaveTitle("Imtihan Manager");
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the sign-in page shows the app's name", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("Imtihan Manager")).toBeVisible();
  });
});
