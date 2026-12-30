import { expect, test } from "@playwright/test";
import { password, setsOwner } from "./config.js";
import { choose, guestPage } from "./helpers.js";

test("a question set goes from the bank or a list to a result", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const page = await guestPage(browser);
  await page.goto("/login");
  await page.getByLabel("E-posta").fill(setsOwner.email);
  await page.getByRole("textbox", { name: "Parola" }).fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page.getByRole("heading", { name: "Sınav yap" })).toBeVisible();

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

  // A number question on its own, with its number in the text and the answer.
  await page.goto("/questions/new");
  const text = page.getByLabel("Soru metni");
  await choose(page, "Soru türü", "Sayı sorusu");
  await text.fill(". sayfayı oku");
  await page.getByLabel("En küçük sayı").fill("9");
  await page.getByLabel("En büyük sayı").fill("8");
  await page.getByRole("button", { name: "Soruyu kaydet" }).click();
  const missing = page.getByText("Sayının çıkacağı yere {sayı} ekleyin.");
  const badRange = page.getByText("En küçük sayıdan büyük olmalı.");
  await expect(missing).toBeVisible();
  await expect(text).toBeFocused();
  await expect(badRange).toBeVisible();
  // It goes where the cursor is.
  await text.press("Home");
  await page.getByRole("button", { name: "Metne sayı ekle" }).click();
  await expect(text).toHaveValue("{sayı}. sayfayı oku");
  await expect(missing).toHaveCount(0);
  await page.getByRole("button", { name: "Örnek cevaba sayı ekle" }).click();
  await expect(page.getByLabel("Örnek cevap (isteğe bağlı)")).toHaveValue("{sayı}");
  await page.getByLabel("En büyük sayı").fill("604");
  await expect(badRange).toHaveCount(0);
  await page.getByRole("button", { name: "Soruyu kaydet" }).click();
  await page.getByLabel("Soru ara").fill("9–604. sayfa");
  await page.getByRole("link", { name: "9–604. sayfayı oku" }).click();
  await expect(text).toHaveValue("{sayı}. sayfayı oku");
  await expect(page.getByText("Soru türü: Sayı sorusu")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Soru türü" })).toHaveCount(0);

  // A set by hand, with a title and criteria.
  await page.goto("/questions");
  await page.getByRole("link", { name: "Soru seti ekle" }).click();
  await page.getByLabel("Setin adı").fill("İhlas");
  await page.getByLabel("1. soru metni").fill("İhlas'ı okuyun");
  await page.getByLabel("2. soru metni").fill("İhlas'ı açıklayın");
  await expect(
    page.getByRole("button", { name: "Kaldır 1. soru" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Sete soru ekle" }).click();
  await page.getByLabel("3. soru metni").fill("Fazla");
  await page.getByRole("button", { name: "Kaldır 3. soru" }).click();
  await page.getByRole("button", { name: "Ölçüt ekle 2. soru" }).click();
  await page.getByLabel("2. soru, 1. ölçütün adı").fill("Anlamı söyler");
  await page.getByRole("button", { name: "Seti kaydet" }).click();
  await expect(page.getByText("Soru seti · 2 soru · Kategorisiz")).toBeVisible();

  // From a list, whose columns depend on the switch.
  await page.getByRole("link", { name: "Soru seti listesi yapıştır" }).click();
  const list = page.getByLabel("Soru seti listesi");
  const answers = page.getByRole("switch", { name: "Cevaplar da var" });
  await expect(answers).toBeChecked();
  await list.fill("Felak'ı okuyun\tFelak'ı açıklayın\nNas'ı okuyun\tNas'ı açıklayın");
  await expect(page.getByText("Bir sette en az 2 soru olmalı")).toBeVisible();
  await answers.click();
  await expect(page.getByText("Her satır 2 soruluk bir set.")).toBeVisible();
  await list.fill("Felak'ı okuyun\tFelak'ı açıklayın\nNas'ı okuyun");
  await expect(page.getByText("2. satır (2. soru eksik)")).toBeVisible();
  await expect(page.getByRole("button", { name: "2 seti ekle" })).toBeDisabled();
  await list.fill("Felak'ı okuyun\tFelak'ı açıklayın\nNas'ı okuyun\tNas'ı açıklayın");
  await choose(page, "Ders", "Elle yaz");
  await page.getByLabel("Tüm setlerin dersi").fill("Kur'an");
  await expect(page.getByText("1. satır (Alan eksik)")).toBeVisible();
  await choose(page, "Alan", "Elle yaz");
  await page.getByLabel("Tüm setlerin alanı").fill("Din");
  await expect(
    page.getByText("yeni oluşturulacak: Din, Din › Kur'an"),
  ).toBeVisible();
  await page.getByRole("button", { name: "2 seti ekle" }).click();
  await expect(page.getByText("2 soru seti eklendi.")).toBeVisible();
  await answers.click();
  // A column can hold the place instead, and is no question then.
  await list.fill("Tarih\tKim?\tO\tNe?\tBu\tNerede?\tOrada");
  await expect(page.getByText("4 soru ve 3 cevap sütunu var")).toBeVisible();
  await choose(page, "Alan", "1. sütun: Tarih");
  await choose(page, "Ders", "Boş bırak");
  await expect(page.getByText("Her satır 3 soruluk bir set.")).toBeVisible();
  // A column that is nothing of the set can be left out.
  await list.fill("Tarih\tKim?\tO\tNe?\tBu\tNerede?\tOrada\tNot");
  await choose(page, "8. sütun: Not", "Kullanma");
  await expect(page.getByText("Her satır 3 soruluk bir set.")).toBeVisible();
  await page.getByRole("button", { name: "1 seti ekle" }).click();
  await expect(page.getByText("1 soru seti eklendi.")).toBeVisible();

  // Saved places are offered for sets too.
  await list.fill("Kaç?\tBeş\tHangi?\tİlki");
  await choose(page, "Alan", "Din");
  await choose(page, "Ders", "Kur'an");
  await expect(page.getByText("yeni oluşturulacak")).toHaveCount(0);
  await expect(page.getByText("Her satır 2 soruluk bir set.")).toBeVisible();

  // The search looks inside a set, which the list names by its first question.
  await page.getByRole("link", { name: "Sorular" }).first().click();
  await page.getByLabel("Soru ara").fill("Nas'ı açıklayın");
  await expect(page.getByRole("link", { name: "Nas'ı okuyun" })).toBeVisible();
  await expect(page.getByRole("link", { name: "İhlas" })).toHaveCount(0);

  await page.goto("/exams");
  await page.getByRole("button", { name: "Sınav hazırla" }).click();
  await page.getByLabel("Sınav adı").fill("Din sözlüsü");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await page.getByRole("checkbox", { name: "9-A" }).click();
  await page.getByRole("button", { name: "Bölüm ekle" }).click();
  await page.getByRole("button", { name: "Soru seti için sıra ekle" }).click();
  await page.getByRole("button", { name: "Soru seti seç" }).click();
  // Only sets of this length can be picked.
  await expect(page.getByRole("checkbox", { name: "Kim?" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "İhlas" })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Kim?" }).click();
  await page.getByRole("button", { name: "Tamam" }).click();

  // The picked one no longer fits, and says so until it's taken out.
  await page
    .getByRole("combobox", { name: "1. bölüm, 1–3. soru: setteki soru sayısı" })
    .click();
  await page.getByRole("option", { name: "2", exact: true }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(page.getByText("1 set uymuyor")).toBeVisible();
  const create = page.getByRole("button", { name: "Sınavı oluştur" });
  await create.click();
  await expect(page.getByRole("alert")).toContainText("“Kim?”");
  await expect(page.getByRole("alert")).toContainText(
    "1. bölümün 2. sorusu için puan girin.",
  );
  await page.getByRole("button", { name: "Soru seti seç" }).click();
  await expect(page.getByText("bu sıralara uymuyor")).toBeVisible();
  await page.getByRole("checkbox", { name: "Kim?" }).click();
  await page.getByRole("button", { name: "Listelenenlerin hepsini seç" }).click();
  await expect(page.getByText("3 soru seti seçili").last()).toBeVisible();
  await page.getByRole("button", { name: "Tamam" }).click();
  await page.getByLabel("1. bölüm, 1. soru en yüksek puanı", { exact: true }).fill("2");
  await page.getByLabel("1. bölüm, 2. soru en yüksek puanı", { exact: true }).fill("3");
  await page.getByLabel("1. bölüm, 2. soru en yüksek puanı", { exact: true }).blur();
  await expect(page.getByText("Toplam 5 puan")).toBeVisible();
  await create.click();
  await page.getByRole("button", { name: "Evet, oluştur" }).click();
  await expect(page.getByText("artık düzenlenemez")).toBeVisible();
  await expect(page.getByText("2 + 3 puan · 3 soru setinden biri")).toBeVisible();

  // Its questions are fixed now.
  await page.goto("/questions");
  await page.getByRole("link", { name: "İhlas" }).click();
  await page.getByRole("button", { name: "Sete soru ekle" }).click();
  await page.getByLabel("3. soru metni").fill("Fazla");
  await page.getByRole("button", { name: "Seti kaydet" }).click();
  await expect(page.getByRole("alert")).toContainText("“Din sözlüsü” sınavında");
  await page.getByRole("button", { name: "Kaldır 3. soru" }).click();
  await page.getByRole("button", { name: "Seti kaydet" }).click();
  await expect(page.getByRole("heading", { name: "Sorular" })).toBeVisible();

  // Starting the exam draws a set, which fills both slots.
  await page.getByRole("link", { name: "Sınav yap" }).click();
  await choose(page, "Sınav", "Din sözlüsü");
  await choose(page, "Öğrenci", "Ayşe Yılmaz");
  await page.getByRole("button", { name: "Sınavı başlat" }).click();
  await expect(page.getByText("setin 1/2. sorusu")).toBeVisible();
  const first = page.getByText(/^(İhlas|Felak|Nas)'ı okuyun$/);
  await expect(first).toBeVisible();
  const before = await first.textContent();
  await expect(
    page.getByRole("button", { name: "2. soru (puanlanmadı)" }),
  ).toBeVisible();

  // A score anywhere in the set asks before replacing all of it.
  await page.getByRole("radio", { name: "1", exact: true }).click();
  await page.getByRole("button", { name: "Sonraki" }).click();
  await expect(page.getByText("setin 2/2. sorusu")).toBeVisible();
  await page.getByRole("button", { name: "Başka set çek" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("bütün soruları");
  await page.getByRole("button", { name: "Evet, değiştir" }).click();
  await expect(page.getByText("setin 1/2. sorusu")).toBeVisible();
  await expect(first).not.toHaveText(before!);
  await expect(page.getByText("Toplam: 0 / 5")).toBeVisible();

  await page.getByRole("radio", { name: "2", exact: true }).click();
  await page.getByRole("button", { name: "Sonraki" }).click();
  // İhlas is scored by its criterion, the others by hand.
  const yes = page.getByRole("radio", { name: "Evet" });
  const three = page.getByRole("radio", { name: "3", exact: true });
  await yes.or(three).click();
  await expect(page.getByText("Toplam: 5 / 5")).toBeVisible();
  await page.getByRole("button", { name: "Sınavı bitir" }).click();
  await page.getByRole("button", { name: "Evet, bitir" }).click();
  await expect(page.getByText("5 / 5 (%100)").first()).toBeVisible();
  await expect(page.getByText("Değiştirildi")).toHaveCount(2);
  await expect(page.getByText("Soru seti:").first()).toBeVisible();

  await page.getByRole("link", { name: "Ayşe Yılmaz" }).click();
  const seen = page.getByRole("table", { name: "Gördüğü sorular" });
  await expect(seen.getByRole("row")).toHaveCount(5);
  await expect(seen.getByText("Soru seti:").first()).toBeVisible();
  await page.context().close();
});
