import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { choose, createInvitation, guestPage, signUp } from "./helpers.js";

async function addQuestion(page: Page, text: string, criteria = false) {
  await page.goto("/questions/new");
  await choose(page, "Kategori", "Gezegenler");
  await page.getByLabel("Soru metni").fill(text);
  if (criteria) {
    await page.getByLabel("Örnek cevap").fill("Sekiz");
    await page.getByRole("button", { name: "Ölçüt ekle" }).click();
    await page.getByLabel("1. ölçütün adı").fill("Doğru sayı");
    await page.getByRole("button", { name: "Ölçüt ekle" }).click();
    await page.getByLabel("2. ölçütün adı").fill("Gezegenleri sayar");
    await choose(page, "2. ölçütün türü", "Sayım");
    await page.getByLabel("2. ölçütün toplam sayısı").fill("8");
    await page.getByLabel("2. ölçütün ağırlığı").fill("3");
    await expect(page.getByText("1. ölçüt · 1 puan")).toBeVisible();
    await expect(page.getByText("2. ölçüt · 3 puan")).toBeVisible();
  }
  await page.getByRole("button", { name: "Soruyu kaydet" }).click();
  await expect(page.getByRole("link", { name: text })).toBeVisible();
}

test("an exam goes from draft to result", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const blocked: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) {
      blocked.push(message.text());
    }
  });
  await page.goto("/classes");
  await page.getByRole("button", { name: "Sınıf ekle" }).click();
  await page.getByLabel("Sınıf adı").fill("9-A");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await page.getByRole("link", { name: "9-A" }).click();
  await page.getByRole("button", { name: "Öğrenci ekle" }).click();
  await page.getByLabel("Ad", { exact: true }).fill("Ayşe");
  await page.getByLabel("Soyad").fill("Yılmaz");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByRole("link", { name: "Ayşe Yılmaz" })).toBeVisible();

  await page.goto("/categories");
  await page.getByRole("button", { name: "Kategori ekle" }).click();
  await page.getByLabel("Kategori adı").fill("Gezegenler");
  const maxPoints = page.getByLabel("Soru başına en yüksek puan");
  await maxPoints.fill("");
  await maxPoints.pressSequentially("2.5");
  await maxPoints.blur();
  await expect(maxPoints).toHaveValue("2,5");
  await maxPoints.fill("4");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByText("soru başına 4 puan · 0 etkin soru")).toBeVisible();

  await addQuestion(page, "Kaç gezegen var?", true);

  // The draft: blocked while incomplete, warned about without spare questions.
  await page.goto("/exams");
  await page.getByRole("button", { name: "Sınav hazırla" }).click();
  await page.getByLabel("Sınav adı").fill("Fen sözlüsü");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(
    page.getByRole("heading", { name: "Sınav taslağı" }),
  ).toBeVisible();
  const create = page.getByRole("button", { name: "Sınavı oluştur" });
  await create.click();
  await expect(page.getByRole("alert")).toContainText(
    "En az bir sınıf seçin.",
  );
  await page.getByRole("checkbox", { name: "9-A" }).click();
  await page.getByRole("button", { name: "Bölüm ekle" }).click();
  await page.getByRole("button", { name: "Soru sırası ekle" }).click();
  await choose(page, "1. bölüm, 1. soru kategorisi", "Gezegenler");
  await page.getByRole("button", { name: "Taslağı kaydet" }).click();
  await expect(page.getByText("Taslak kaydedildi.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "9-A" })).toBeChecked();
  await create.click();
  await expect(page.getByRole("alertdialog")).toContainText("yedek soru yok");
  await page.getByRole("button", { name: "Evet, oluştur" }).click();
  await expect(page.getByText("artık düzenlenemez")).toBeVisible();

  // An examiner runs it.
  const email = "examiner@example.com";
  const link = await createInvitation(page, email, "Sınav görevlisi");
  const examiner = await guestPage(browser);
  await signUp(examiner, link, email);
  await choose(examiner, "Sınav", "Fen sözlüsü");
  await choose(examiner, "Öğrenci", "Ayşe Yılmaz");
  await examiner.getByRole("button", { name: "Sınavı başlat" }).click();
  await examiner.getByRole("button", { name: "Soru çek" }).click();
  await expect(examiner.getByText("Kaç gezegen var?")).toBeVisible();
  await expect(examiner.getByText("Sekiz")).toBeVisible();

  await examiner.getByRole("button", { name: "Başka soru çek" }).click();
  await expect(examiner.getByRole("alert")).toHaveText(
    "Bu kategoride çekilecek başka soru kalmadı.",
  );
  await addQuestion(page, "En büyük gezegen hangisi?");
  // The old question takes no score while it's being replaced, and a note still
  // waiting to be saved goes with it.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await examiner.route("**/reroll", async (route) => {
    await held;
    await route.continue();
  });
  const note = examiner.getByLabel("Not");
  await note.fill("Eski soru");
  // Not a real click, which would leave the note and save it first.
  await examiner
    .getByRole("button", { name: "Başka soru çek" })
    .dispatchEvent("click");
  await expect(examiner.locator("[inert]").getByLabel("Not")).toBeVisible();
  await examiner.waitForTimeout(600);
  release();
  await expect(examiner.getByText("En büyük gezegen hangisi?")).toBeVisible();
  await expect(examiner.locator("[inert]")).toHaveCount(0);
  await expect(note).toHaveValue("");
  await expect(examiner.getByRole("alert")).toHaveCount(0);
  await examiner.unroute("**/reroll");
  // Manual points, up to the category's 4.
  await examiner.getByRole("radio", { name: "3,5", exact: true }).click();
  await expect(examiner.getByText("Toplam: 3,5 / 4")).toBeVisible();
  await expect(examiner.getByText("Kaydedildi")).toBeVisible();

  // A second attempt, scored by criteria, survives a failed save and a reload.
  await examiner.getByRole("button", { name: "Sınavı bitir" }).click();
  await examiner.getByRole("button", { name: "Evet, bitir" }).click();
  await expect(examiner.getByText("3,5 / 4 (%87,5)").first()).toBeVisible();
  await addSecondAttempt(examiner);

  // The student's history holds both attempts.
  await examiner.getByRole("link", { name: "Ayşe Yılmaz" }).click();
  const seen = examiner.getByRole("table", { name: "Gördüğü sorular" });
  await expect(
    seen.getByRole("row").filter({ hasText: "Kaç gezegen var?" }),
  ).toContainText("2,5 / 4");
  await expect(
    examiner.getByRole("table", { name: "Sınavlar" }).getByRole("row"),
  ).toHaveCount(3);

  // Only the admin can reopen.
  await examiner.getByRole("link", { name: "Fen sözlüsü" }).first().click();
  await expect(examiner.getByText("Bitti")).toBeVisible();
  await expect(
    examiner.getByRole("button", { name: "Yeniden aç" }),
  ).toHaveCount(0);
  await page.goto(examiner.url());
  await page.getByRole("button", { name: "Yeniden aç" }).click();
  await page.getByRole("button", { name: "Evet, aç" }).click();
  await expect(page.getByText("Yeniden açıldı")).toBeVisible();
  await expect(page.getByText("Devam ediyor")).toBeVisible();

  // The admin finishes it for the examiner.
  await page.getByRole("button", { name: "Devral" }).click();
  await page.getByRole("button", { name: "Evet, devral" }).click();
  await expect(page.getByText("önceki görevli: Yeni Kişi")).toBeVisible();
  await page.getByRole("link", { name: "Devam et" }).click();
  await page.getByRole("button", { name: "Sınavı bitir" }).click();
  await page.getByRole("button", { name: "Evet, bitir" }).click();
  await expect(page.getByText("Bitti")).toBeVisible();

  // On paper, only the result is left.
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("heading", { name: "Fen sözlüsü" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ayşe Yılmaz" })).toBeVisible();
  await expect(page.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.emulateMedia({ media: null });

  await page.getByRole("link", { name: "Sonuçlar" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV indir" }).click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(csv).toContain("\uFEFFTarih;Öğrenci;");
  // Added without a number, so the app made one.
  expect(csv).toMatch(/;Ayşe Yılmaz;[A-Z\d]{4};9-A;Fen sözlüsü;/);

  // An archived exam leaves the examiner's list, and comes back.
  await page.getByRole("link", { name: "Sınavlar" }).click();
  await page.getByRole("button", { name: "Arşivle Fen sözlüsü" }).click();
  await expect(page.getByText("Henüz sınav yok.")).toBeVisible();
  await examiner.goto("/");
  await expect(
    examiner.getByText("Kullanıma açılmış bir sınav yok."),
  ).toBeVisible();
  await page.getByRole("radio", { name: "Arşiv" }).click();
  await page.getByRole("button", { name: "Arşivden çıkar Fen sözlüsü" }).click();
  await expect(page.getByText("Arşivde sınav yok.")).toBeVisible();
  await examiner.context().close();

  // Erasing the student takes the results along.
  await page.getByRole("link", { name: "Sınıflar" }).click();
  await page.getByRole("link", { name: "9-A" }).click();
  await page.getByRole("button", { name: "Arşivle Ayşe Yılmaz" }).click();
  await expect(page.getByText("Bu sınıfta öğrenci yok.")).toBeVisible();
  await page.getByRole("radio", { name: "Arşiv" }).click();
  await page.getByRole("link", { name: "Ayşe Yılmaz" }).click();
  await expect(page.getByText("Arşivde")).toBeVisible();
  await page.getByRole("button", { name: "Tüm verilerini sil" }).click();
  await page.getByRole("button", { name: "Evet, hepsini sil" }).click();
  await expect(page.getByRole("heading", { name: "Sınıflar" })).toBeVisible();
  await page.getByRole("link", { name: "Sonuçlar" }).click();
  await expect(page.getByText("Henüz sonuç yok.")).toBeVisible();
  expect(blocked).toEqual([]);
});

async function addSecondAttempt(examiner: Page) {
  await examiner.getByRole("link", { name: "Sınav yap" }).click();
  await choose(examiner, "Sınav", "Fen sözlüsü");
  await choose(examiner, "Öğrenci", "Ayşe Yılmaz");
  await examiner.getByRole("button", { name: "Sınavı başlat" }).click();
  await examiner.getByRole("button", { name: "Soru çek" }).click();
  await expect(examiner.getByLabel("Not")).toBeVisible();
  const planets = examiner.getByText("Kaç gezegen var?");
  if (!(await planets.isVisible())) {
    await examiner.getByRole("button", { name: "Başka soru çek" }).click();
  }
  await expect(planets).toBeVisible();

  await examiner.route("**/api/attempts/*/draws/*", (route) => route.abort());
  await examiner.getByRole("radio", { name: "Evet" }).click();
  await expect(examiner.getByRole("alert")).toContainText(
    "Bazı değişiklikler kaydedilemedi.",
  );
  await expect(examiner.getByRole("radio", { name: "Evet" })).toBeChecked();
  await examiner.unroute("**/api/attempts/*/draws/*");
  await examiner
    .getByRole("radiogroup", { name: "Gezegenleri sayar" })
    .getByRole("radio", { name: "4", exact: true })
    .click();
  await examiner.getByRole("button", { name: "Tekrar kaydet" }).click();
  await expect(examiner.getByText("Kaydedildi")).toBeVisible();
  await examiner.getByLabel("Not").fill("Neptün'ü unuttu");
  await examiner.getByRole("link", { name: "Sınav yap" }).click();

  await examiner.reload();
  await examiner.getByRole("link", { name: "Devam et" }).click();
  await expect(examiner.getByText("Toplam: 2,5 / 4")).toBeVisible();
  await expect(examiner.getByLabel("Not")).toHaveValue("Neptün'ü unuttu");
  await examiner.getByRole("button", { name: "Sınavı bitir" }).click();
  await examiner.getByRole("button", { name: "Evet, bitir" }).click();
  await expect(examiner.getByText("Gezegenleri sayar: 4 / 8")).toBeVisible();
  await expect(examiner.getByText("Not: Neptün'ü unuttu")).toBeVisible();
}
