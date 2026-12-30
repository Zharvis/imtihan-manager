import { expect, test } from "@playwright/test";

test("the header and the tab show the app's name", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("banner")).toContainText("Imtihan Manager");
  await expect(page).toHaveTitle("Imtihan Manager");
});

test("the app's name leads to the start page", async ({ page }) => {
  await page.goto("/members");
  await page.getByRole("link", { name: "Imtihan Manager" }).click();
  await expect(page.getByRole("heading", { name: "Sınav yap" })).toBeVisible();
  await expect(page).toHaveURL("/");
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the sign-in page shows the app's name", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("Imtihan Manager")).toBeVisible();
  });
});
