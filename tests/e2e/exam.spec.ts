import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import {
  choose,
  createInvitation,
  finishAndOpenResult,
  guestPage,
  rowAction,
  signUp,
} from "./helpers.js";

async function addQuestion(page: Page, text: string, criteria = false) {
  await page.goto("/questions/new");
  await choose(page, "Alan, ders ya da konu", "Fen › Astronomi");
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
    await expect(page.getByText("1. ölçüt · %25")).toBeVisible();
    await expect(page.getByText("2. ölçüt · %75")).toBeVisible();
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

  await page.goto("/questions");
  await page.getByRole("button", { name: "Alan ekle" }).click();
  await page.getByLabel("Alan adı").fill("Fen");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("treeitem", { name: "Fen" }).click();
  await page.getByRole("button", { name: "Ders ekle Fen" }).click();
  await page.getByLabel("Ders adı").fill("Astronomi");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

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
  await page.getByRole("button", { name: "Soru ekle" }).click();
  await create.click();
  await expect(page.getByRole("alert")).toContainText(
    "1. bölümün 1. sorusu için puan girin.",
  );
  await page.getByRole("button", { name: "Soru seç 1. bölüm, 1. soru" }).click();
  await page.getByLabel("Soru ara").fill("gezegen");
  // Searching doesn't send the exam's form.
  await page.getByLabel("Soru ara").press("Enter");
  await page.getByRole("checkbox", { name: "Kaç gezegen var?" }).click();
  await expect(page.getByText("1 soru seçili")).toBeVisible();
  await page.getByRole("button", { name: "Tamam" }).click();
  const points = page.getByLabel("1. bölüm, 1. soru en yüksek puanı", {
    exact: true,
  });
  await points.pressSequentially("2.5");
  await points.blur();
  await expect(points).toHaveValue("2,5");
  await points.fill("4");
  await points.blur();
  await expect(page.getByText("Toplam 4 puan")).toBeVisible();

  // A copy shares the questions, so one of them can't be filled.
  await rowAction(page, "1. bölüm, 1. soru", "Çoğalt");
  await expect(page.getByText("Toplam 8 puan")).toBeVisible();
  await create.click();
  await expect(page.getByRole("alert")).toContainText(
    "toplam 1 farklı soru seçilmiş, en az 2 gerekiyor",
  );
  await rowAction(page, "1. bölüm, 2. soru", "Kaldır");
  await page.getByRole("button", { name: "Taslağı kaydet" }).click();
  await expect(page.getByText("Taslak kaydedildi.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "9-A" })).toBeChecked();
  await create.click();
  await expect(page.getByRole("alertdialog")).toContainText("Yedek soru yok");
  await page.getByRole("button", { name: "Vazgeç" }).click();
  await addQuestion(page, "En büyük gezegen hangisi?");
  await page.goto("/exams");
  await page.getByRole("link", { name: "Fen sözlüsü" }).click();
  await page.getByRole("button", { name: "Soru seç 1. bölüm, 1. soru" }).click();
  await page.getByRole("treeitem", { name: "Fen" }).click();
  await page.getByRole("button", { name: "Listelenenlerin hepsini seç" }).click();
  await expect(page.getByText("2 soru seçili").last()).toBeVisible();
  await page.getByRole("button", { name: "Tamam" }).click();
  await create.click();
  await expect(page.getByRole("alertdialog")).not.toContainText("Yedek");
  await page.getByRole("button", { name: "Evet, oluştur" }).click();
  await expect(page.getByText("artık düzenlenemez")).toBeVisible();

  // With one question archived, the other is sure to be drawn first.
  const spare = "En büyük gezegen hangisi?";
  await page.goto("/questions");
  await page.getByRole("button", { name: `Arşivle ${spare}` }).click();
  await expect(page.getByRole("link", { name: spare })).toHaveCount(0);
  // The exam can't do without the last one.
  await page.getByRole("button", { name: "Arşivle Kaç gezegen var?" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "“Fen sözlüsü” sınavının soruları yetmiyor",
  );

  // An examiner runs it.
  const email = "examiner@example.com";
  const link = await createInvitation(page, email, "Sınav görevlisi");
  const examiner = await guestPage(browser);
  await signUp(examiner, link, email);
  await examiner.getByRole("button", { name: "Sınavı başlat" }).click();
  await expect(examiner.getByText("Kaç gezegen var?")).toBeVisible();
  await expect(examiner.getByText("Sekiz")).toBeVisible();

  await examiner.getByRole("button", { name: "Başka soru çek" }).click();
  await expect(examiner.getByRole("alert")).toHaveText(
    "Bu sıra için çekilecek başka soru kalmadı.",
  );
  await page.goto("/questions?archived=true");
  await page.getByRole("button", { name: `Arşivden çıkar ${spare}` }).click();
  await expect(page.getByText("Arşivde soru yok.")).toBeVisible();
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
  // Manual points, up to the slot's 4.
  await examiner.getByRole("radio", { name: "3,5", exact: true }).click();
  await expect(examiner.getByText("Toplam: 3,5 / 4")).toBeVisible();
  await expect(examiner.getByText("Kaydedildi")).toBeVisible();

  // A second attempt, scored by criteria, survives a failed save and a reload.
  await finishAndOpenResult(examiner);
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
  await finishAndOpenResult(page);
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

  // The exam is the template for the next one, which can differ.
  await page.getByRole("radio", { name: "Etkin" }).click();
  await page.getByRole("button", { name: "Çoğalt Fen sözlüsü" }).click();
  await expect(page.getByLabel("Yeni sınavın adı")).toHaveValue(
    "Fen sözlüsü (kopya)",
  );
  await page.getByLabel("Yeni sınavın adı").fill("Fen sözlüsü 2");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(
    page.getByRole("heading", { name: "Sınav taslağı" }),
  ).toBeVisible();
  await expect(page.getByLabel("Sınav adı")).toHaveValue("Fen sözlüsü 2");
  await expect(page.getByRole("checkbox", { name: "9-A" })).toBeChecked();
  await expect(page.getByText("2 soru seçili")).toBeVisible();
  await expect(page.getByText("Toplam 4 puan")).toBeVisible();

  // An exam that was run can be deleted once its results are.
  const removeExam = async () => {
    await page.getByRole("link", { name: "Sınavlar" }).click();
    await page
      .getByRole("button", { name: "Sil Fen sözlüsü", exact: true })
      .click();
    await page.getByRole("button", { name: "Evet, sil" }).click();
  };
  await removeExam();
  await expect(page.getByRole("alert")).toContainText("silinemez");
  await page.getByRole("link", { name: "Sonuçlar" }).click();
  const removeResult = page.getByRole("button", { name: /^Sil Ayşe Yılmaz/ });
  await expect(removeResult).toHaveCount(2);
  await removeResult.first().click();
  await page.getByRole("button", { name: "Evet, sil" }).click();
  await expect(removeResult).toHaveCount(1);
  await page.getByRole("link", { name: "Ayşe Yılmaz", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Ayşe Yılmaz" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Fen sözlüsü" }).click();
  await expect(page.getByText("Bitti")).toBeVisible();
  await page.getByRole("link", { name: "Sınavlar" }).click();
  await page.getByRole("link", { name: "Fen sözlüsü (aç)", exact: true }).click();
  await page.getByRole("button", { name: "Sonuçları sil" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("1 sonucu");
  await page.getByRole("button", { name: "Evet, hepsini sil" }).click();
  await expect(
    page.getByRole("button", { name: "Sonuçları sil" }),
  ).toHaveCount(0);
  // The deleted result isn't kept for going back to it. The error only shows
  // after the query's own retries.
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole("alert")).toContainText("Kayıt bulunamadı.", {
    timeout: 15_000,
  });
  await page.goBack();
  await expect(page.getByText("Henüz sınav yok.")).toBeVisible();
  await removeExam();
  await expect(
    page.getByRole("link", { name: "Fen sözlüsü (aç)", exact: true }),
  ).toHaveCount(0);

  // Erasing the student leaves nothing behind.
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
  await expect(examiner.getByText("Bekleyen öğrenci kalmadı")).toBeVisible();
  await examiner.getByRole("tab", { name: "Tamamlananlar 1" }).click();
  await examiner
    .getByRole("button", { name: "Tekrar sınav yap Ayşe Yılmaz" })
    .click();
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
  await examiner.getByRole("tab", { name: "Devam edenler 1" }).click();
  await examiner.getByRole("link", { name: "Devam et" }).click();
  await expect(examiner.getByText("Toplam: 2,5 / 4")).toBeVisible();
  await expect(examiner.getByLabel("Not")).toHaveValue("Neptün'ü unuttu");
  await finishAndOpenResult(examiner);
  await expect(examiner.getByText("Gezegenleri sayar: 4 / 8")).toBeVisible();
  await expect(examiner.getByText("Not: Neptün'ü unuttu")).toBeVisible();
}

test("a draft sets every minimum at once and asks its own number question", async ({
  page,
}) => {
  await page.goto("/exams");
  await page.getByRole("button", { name: "Sınav hazırla" }).click();
  await page.getByLabel("Sınav adı").fill("Sayfa okuma");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await page.getByRole("button", { name: "Bölüm ekle" }).click();
  await page.getByRole("button", { name: "Diğer soru türleri" }).click();
  await page.getByRole("menuitem", { name: "Sayı sorusu" }).click();
  const slot = "1. bölüm, 1. soru";
  const minimum = page.getByLabel(`${slot} en düşük puanı`);
  const maximum = page.getByLabel(`${slot} en yüksek puanı`, { exact: true });
  const rule = page.getByRole("switch", { name: "En düşük puan uygula" });
  const percent = page.getByLabel("En düşük puan yüzdesi");
  await maximum.fill("10");
  await maximum.blur();

  // Off, then each slot's own, then a percentage of its maximum.
  await expect(rule).not.toBeChecked();
  await expect(percent).toBeDisabled();
  await expect(minimum).toBeDisabled();
  await expect(minimum).toHaveCSS("opacity", "0.5");
  await rule.click();
  await minimum.fill("3");
  await percent.fill("50");
  await percent.blur();
  await expect(minimum).toBeDisabled();
  await expect(minimum).toHaveValue("5");
  await maximum.fill("5");
  await maximum.blur();
  await expect(minimum).toHaveValue("2,5");
  await percent.fill("");
  await percent.blur();
  await expect(minimum).toBeEnabled();
  await expect(minimum).toHaveValue("3");
  await percent.fill("50");
  await percent.blur();

  await page.getByRole("button", { name: "Sınavı oluştur" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "1. bölümün 1. sorusu için sayı aralığını girin.",
  );
  const text = page.getByLabel(`${slot} metni`);
  await text.fill(". sayfayı okuyun");
  await text.press("Home");
  await page.getByRole("button", { name: "Metne sayı ekle" }).click();
  await expect(text).toHaveValue("{sayı}. sayfayı okuyun");
  await expect(text).toBeFocused();
  await page.getByLabel(`${slot}, en küçük sayı`).fill("1");
  await page.getByLabel(`${slot}, en büyük sayı`).fill("604");
  await page.getByRole("button", { name: "Taslağı kaydet" }).click();
  await expect(page.getByText("Taslak kaydedildi.")).toBeVisible();
  await page.reload();
  await expect(rule).toBeChecked();
  await expect(percent).toHaveValue("50");
  await expect(minimum).toHaveValue("2,5");
  // The slot's own minimum is still there.
  await percent.fill("");
  await percent.blur();
  await expect(minimum).toHaveValue("3");
  await percent.fill("50");
  await percent.blur();
  await page.getByRole("button", { name: "Taslağı kaydet" }).click();
  await expect(page.getByText("Taslak kaydedildi.")).toBeVisible();
  await expect(page.getByLabel(`${slot} metni`)).toHaveValue(
    "{sayı}. sayfayı okuyun",
  );

  await page.goto("/classes");
  await page.getByRole("button", { name: "Sınıf ekle" }).click();
  await page.getByLabel("Sınıf adı").fill("9-S");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await page.getByRole("link", { name: "9-S" }).click();
  await page.getByRole("button", { name: "Öğrenci ekle" }).click();
  await page.getByLabel("Ad", { exact: true }).fill("Can");
  await page.getByLabel("Soyad").fill("Demir");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByRole("link", { name: "Can Demir" })).toBeVisible();
  await page.goto("/exams");
  await page.getByRole("link", { name: "Sayfa okuma" }).click();
  await page.getByRole("checkbox", { name: "9-S" }).click();
  await page.getByRole("button", { name: "Sınavı oluştur" }).click();
  await page.getByRole("button", { name: "Evet, oluştur" }).click();
  await expect(page.getByText("1–604. sayfayı okuyun")).toBeVisible();
  await expect(page.getByText("2,5–5 puan · sayı sorusu")).toBeVisible();
  const examId = page.url().split("/").at(-1)!;

  const { id: studentId } = (
    await (await page.request.get(`/api/exams/${examId}/students`)).json()
  )[0];
  const started = await page.request.post("/api/attempts", {
    data: { examId, studentId },
    headers: { origin: new URL(page.url()).origin },
  });
  const { id } = await started.json();
  await page.goto(`/attempts/${id}`);
  const asked = page.getByText(/^\d+\. sayfayı okuyun$/);
  await expect(asked).toBeVisible();
  const before = (await asked.textContent())!;
  await expect(
    page.getByRole("button", { name: "Başka soru çek" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Başka sayı çek" }).click();
  await expect(asked).not.toHaveText(before);
  // From the minimum up.
  await expect(page.getByRole("radio", { name: "2", exact: true })).toHaveCount(0);
  await page.getByRole("radio", { name: "2,5", exact: true }).click();
  await expect(page.getByText("Toplam: 2,5 / 5")).toBeVisible();
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await finishAndOpenResult(page);
  await expect(page.getByText("2,5 / 5 (%50)").first()).toBeVisible();
});
