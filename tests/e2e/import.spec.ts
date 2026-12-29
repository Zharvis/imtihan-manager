import { expect, test } from "@playwright/test";

test("students are added by pasting a list", async ({ page }) => {
  await page.goto("/classes");
  await page.getByRole("button", { name: "Sınıf ekle" }).click();
  await page.getByLabel("Sınıf adı").fill("7-C");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await page.getByRole("link", { name: "7-C" }).click();
  await page.getByRole("link", { name: "Öğrenci listesi yapıştır" }).click();
  await expect(
    page.getByRole("heading", { name: "Toplu öğrenci ekle" }),
  ).toBeVisible();

  const list = page.getByLabel("Öğrenci listesi");
  const add = page.getByRole("button", { name: "2 öğrenciyi ekle" });
  await list.fill("Ece\tKurt\t\t41\nEfe");
  await expect(page.getByText("2. satır (Soyad eksik)")).toBeVisible();
  await expect(add).toBeDisabled();
  await list.fill("Ece\tKurt\t\t41\nEfe\tAk\t7-D");
  await expect(page.getByText("yeni oluşturulacak: 7-D")).toBeVisible();
  await add.click();
  await expect(page.getByText("2 öğrenci eklendi.")).toBeVisible();

  await page.getByRole("link", { name: "Sınıflar", exact: true }).click();
  await page.getByRole("link", { name: "7-D" }).click();
  await expect(page.getByRole("link", { name: "Efe Ak" })).toBeVisible();
  await page.getByRole("link", { name: "Sınıflar", exact: true }).click();
  await page.getByRole("link", { name: "7-C" }).click();
  await expect(page.getByRole("link", { name: "Ece Kurt" })).toBeVisible();
});
