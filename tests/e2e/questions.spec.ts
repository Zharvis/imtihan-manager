import { expect, test } from "@playwright/test";
import { agentOwner, password } from "./config.js";
import { choose, guestPage } from "./helpers.js";

test("questions are sorted into a tree, and survive its changes", async ({
  browser,
}) => {
  // In an organization of its own, so the exam's test can run beside it.
  const page = await guestPage(browser);
  await page.goto("/login");
  await page.getByLabel("E-posta").fill(agentOwner.email);
  await page.getByRole("textbox", { name: "Parola" }).fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page.getByRole("heading", { name: "Sınav yap" })).toBeVisible();

  const add = async (button: string, label: string, name: string) => {
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: button }).click();
    await page.getByLabel(label).fill(name);
    await page.getByRole("button", { name: "Kaydet" }).click();
  };
  const item = (name: string) => page.getByRole("treeitem", { name });
  // The item holds its children too, so press its own row.
  const select = (name: string) =>
    item(name).locator('[data-slot="tree-label"]').first().click();
  const questions = ["Türev nedir?", "Limit nedir?"];

  for (const text of questions) {
    await page.goto("/questions/new");
    await page.getByLabel("Soru metni").fill(text);
    await page.getByRole("button", { name: "Soruyu kaydet" }).click();
    await expect(page.getByRole("link", { name: text })).toBeVisible();
  }
  await add("Alan ekle", "Alan adı", "Matematik");
  await select("Matematik");
  await expect(page.getByText("Eşleşen soru yok.")).toBeVisible();
  await add("Ders ekle Matematik", "Ders adı", "Kalkülüs");
  await select("Kalkülüs");
  await add("Konu ekle Kalkülüs", "Konu adı", "Türev");
  await expect(item("Türev")).toBeVisible();
  await add("Alan ekle", "Alan adı", "matematik");
  await expect(page.getByRole("alert")).toContainText("zaten var");
  await page.getByRole("button", { name: "Vazgeç" }).click();

  // Both move at once.
  await select("Kategorisiz");
  await page.getByLabel("Soru ara").fill("nedir");
  await page.getByRole("button", { name: "Hepsini seç" }).click();
  await page.getByRole("button", { name: "Seçilenleri taşı" }).click();
  await choose(page, "Alan, ders ya da konu", "Matematik › Kalkülüs › Türev");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByText("Eşleşen soru yok.")).toBeVisible();
  await select("Matematik");
  for (const text of questions) {
    await expect(page.getByRole("link", { name: text })).toBeVisible();
  }

  // Deleting the course moves them up.
  await select("Kalkülüs");
  await page.getByRole("button", { name: "Sil Kalkülüs" }).click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "2 soru silinmez, “Matematik” altına taşınır",
  );
  await page.getByRole("button", { name: "Evet, sil" }).click();
  await expect(item("Kalkülüs")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Türev nedir?" })).toBeVisible();

  // On a phone the tree opens from a button.
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.getByRole("tree")).toBeHidden();
  await page.getByRole("button", { name: "Konular: Matematik" }).click();
  await select("Tüm sorular");
  await expect(page.getByRole("tree")).toBeHidden();

  for (const text of questions) {
    await page.getByRole("button", { name: `Sil ${text}` }).click();
    await page.getByRole("button", { name: "Evet, sil" }).click();
    await expect(page.getByRole("link", { name: text })).toHaveCount(0);
  }
  await page.context().close();
});
