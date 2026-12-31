import { expect, test } from "@playwright/test";
import { outsider } from "./config.js";
import { signIn } from "./helpers.js";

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

test("someone changes their own name", async ({ browser }) => {
  const page = await signIn(browser, outsider.email);
  const account = page.getByRole("button", { name: "Hesap" });
  await page.goto("/members");
  const members = page.getByRole("list", { name: "Üyeler" });
  await expect(members).toContainText(outsider.email);
  await account.click();
  await page.getByRole("menuitem", { name: "Ayarlar" }).click();
  // Their name is still the email that the server command gave them.
  const name = page.getByLabel("Ad soyad");
  await expect(name).toHaveValue("");
  await name.fill("  ");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByText("Bu alan boş bırakılamaz.")).toBeVisible();
  await name.fill(" ibrahim Yılmaz ");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await expect(account).toHaveText("İ\u200CY");
  await page.getByRole("link", { name: "Üyeler" }).click();
  await expect(members).toContainText("ibrahim Yılmaz");
  await page.goto("/settings");
  await expect(name).toHaveValue("ibrahim Yılmaz");
  await page.context().close();
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the sign-in page shows the app's name", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("Imtihan Manager")).toBeVisible();
  });
});
