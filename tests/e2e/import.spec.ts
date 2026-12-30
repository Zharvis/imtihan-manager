import { expect, test } from "@playwright/test";
import { choose } from "./helpers.js";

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

  // Columns in another order are chosen by hand.
  await page.getByRole("link", { name: "Öğrenci listesi yapıştır" }).click();
  await list.fill("1\tTaş\tCan");
  await choose(page, "Soyad", "2. sütun: Taş");
  await page.getByRole("combobox", { name: "Ad", exact: true }).click();
  await page.getByRole("option", { name: "3. sütun: Can" }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Sınıf", exact: true }).click();
  await page.getByRole("option", { name: "Boş bırak" }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(
    page
      .getByRole("table", { name: "Önizleme" })
      .getByRole("row")
      .nth(1)
      .getByRole("cell"),
  ).toHaveText(["1", "Can", "Taş", "7-D", "Otomatik"]);
  await page.getByRole("button", { name: "1 öğrenciyi ekle" }).click();
  await expect(page.getByText("1 öğrenci eklendi.")).toBeVisible();
  await page.getByRole("link", { name: "Sınıflar", exact: true }).click();
  await page.getByRole("link", { name: "7-C" }).click();
  await expect(page.getByRole("link", { name: "Ece Kurt" })).toBeVisible();

  // One saved class for the whole list.
  await page.goto("/classes/import");
  await list.fill("Nur\tAy");
  await expect(page.getByText("1. satır (Sınıf eksik)")).toBeVisible();
  await page.getByRole("combobox", { name: "Sınıf", exact: true }).click();
  await page.getByRole("option", { name: "7-C", exact: true }).click();
  await page.getByRole("button", { name: "1 öğrenciyi ekle" }).click();
  await expect(page.getByText("1 öğrenci eklendi.")).toBeVisible();
});

test("questions are added by pasting a list and choosing its columns", async ({
  page,
}) => {
  await page.goto("/questions");
  await page.getByRole("link", { name: "Soru listesi yapıştır" }).click();
  const list = page.getByLabel("Soru listesi");
  const add = page.getByRole("button", { name: "2 soruyu ekle" });
  const preview = page.getByRole("table", { name: "Önizleme" });

  // Course, topic, question: the field isn't in the list.
  await list.fill(
    'Optik\tRenk\tGök neden mavi?\nOptik\tAyna\t"Düz ayna nedir,\nnerede kullanılır?"',
  );
  await expect(page.getByText("1. satır (Alan eksik)")).toBeVisible();
  await expect(add).toBeDisabled();
  await choose(page, "Alan", "Elle yaz");
  await page.getByLabel("Tüm soruların alanı").fill("Fizik");
  await expect(
    page.getByText("yeni oluşturulacak: Fizik, Fizik › Optik, Fizik › Optik › Renk"),
  ).toBeVisible();

  // Swapping two columns shows in the preview.
  await choose(page, "Ders", "2. sütun: Renk");
  await choose(page, "Konu", "1. sütun: Optik");
  await expect(preview.getByRole("row").nth(1).getByRole("cell")).toHaveText([
    "1",
    "Gök neden mavi?",
    "–",
    "Fizik",
    "Renk",
    "Optik",
  ]);
  await choose(page, "Ders", "1. sütun: Optik");
  await choose(page, "Konu", "2. sütun: Renk");

  await page.getByLabel("İlk satır başlık").click();
  await expect(page.getByRole("button", { name: "1 soruyu ekle" })).toBeVisible();
  await page.getByLabel("İlk satır başlık").click();
  await add.click();
  await expect(page.getByText("2 soru eklendi.")).toBeVisible();

  // From a place, its names are filled in.
  await page.getByRole("link", { name: "Sorular", exact: true }).first().click();
  await page
    .getByRole("treeitem", { name: "Fizik" })
    .locator('[data-slot="tree-label"]')
    .first()
    .click();
  await expect(page.getByRole("link", { name: "Gök neden mavi?" })).toBeVisible();
  await page.getByRole("link", { name: "Soru listesi yapıştır" }).click();
  await list.fill("Optik\tRenk\tGök neden mavi?");
  const field = page.getByRole("combobox", { name: "Alan" });
  await expect(field).toHaveText("Fizik");
  await page.getByRole("button", { name: "1 soruyu ekle" }).click();
  await expect(page.getByText("zaten kayıtlı olan 1 soru atlandı")).toBeVisible();

  // Saved places can be chosen, each below the one chosen above it.
  await list.fill("Işık nedir?");
  await choose(page, "Ders", "Optik");
  await choose(page, "Konu", "Ayna");
  await expect(preview.getByRole("row").nth(1).getByRole("cell")).toHaveText([
    "1",
    "Işık nedir?",
    "–",
    "Fizik",
    "Optik",
    "Ayna",
  ]);
  await expect(page.getByText("yeni oluşturulacak")).toHaveCount(0);
  await choose(page, "Alan", "Boş bırak");
  await expect(page.getByRole("combobox", { name: "Ders" })).toHaveText("Boş bırak");
  await choose(page, "Alan", "Fizik");
  await page.getByRole("button", { name: "1 soruyu ekle" }).click();
  await expect(page.getByText("1 soru eklendi.")).toBeVisible();
});
