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

test("the settings open from the initials, and lead back", async ({ page }) => {
  await page.goto("/members");
  await page.getByRole("button", { name: "Hesap" }).click();
  await page.getByRole("menuitem", { name: "Ayarlar" }).click();
  const settings = page.getByRole("heading", { name: "Ayarlar", level: 1 });
  await expect(settings).toBeVisible();
  await page.getByRole("link", { name: "Sınıflar" }).click();
  await expect(page.getByRole("heading", { name: "Sınıflar" })).toBeVisible();
  await page.goBack();
  await expect(settings).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Acme üyeleri" })).toBeVisible();
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the sign-in page shows the app's name", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("Imtihan Manager")).toBeVisible();
  });
});
