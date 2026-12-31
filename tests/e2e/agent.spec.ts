import { expect, test, type Page } from "@playwright/test";
import { agentOwner, password } from "./config.js";
import { guestPage, signUp } from "./helpers.js";

interface Entry {
  ref: string;
  component: string;
  label?: string;
  value?: unknown;
  confirm?: string;
  offPage?: boolean;
}

interface Tool {
  name: string;
  execute: (input: object) => unknown;
}

/** Stands in for the API that a browser with a built-in agent provides. */
async function provideModelContext(page: Page) {
  await page.addInitScript(() => {
    const tools = new Map<string, Tool>();
    Object.assign(window, { agentTools: tools });
    Object.defineProperty(document, "modelContext", {
      value: {
        registerTool: async (tool: Tool) => {
          tools.set(tool.name, tool);
        },
      },
    });
  });
}

/** After a page load, which drops the tools until the app offers them again. */
const bridgeReady = (page: Page) =>
  page.waitForFunction(() =>
    (window as unknown as { agentTools: Map<string, Tool> }).agentTools.has(
      "act",
    ),
  );

const call = <T>(page: Page, name: string, input: object = {}) =>
  page.evaluate(
    ([tool, args]) => {
      const { agentTools } = window as unknown as {
        agentTools: Map<string, Tool>;
      };
      return agentTools.get(tool)!.execute(args);
    },
    [name, input] as const,
  ) as Promise<T>;

const act = (page: Page, steps: [string, string, ...unknown[]][]) =>
  call<{ ok: boolean; error?: { step?: number; message: string } }>(page, "act", {
    steps: steps.map(([ref, action, ...args]) => ({ ref, action, args })),
  });

// Unlike Playwright, the bridge doesn't wait for a list to load or a dialog to
// close. Nothing has run yet when the first step finds its control out of reach.
const outOfReach = /^No component | is behind /;

/**
 * Takes `[ref, action, ...args]`. Choose from a menu in one step, by pressing its
 * button with the item's text: `["Seçenekler Ali", "press", "Kaldır"]`.
 */
async function run(page: Page, steps: [string, string, ...unknown[]][]) {
  const deadline = Date.now() + 5_000;
  let result = await act(page, steps);
  while (
    !result.ok &&
    result.error?.step === 0 &&
    outOfReach.test(result.error.message) &&
    Date.now() < deadline
  ) {
    await page.waitForTimeout(100);
    result = await act(page, steps);
  }
  expect(result.ok, JSON.stringify(result)).toBe(true);
}

/** The labels on the page, after checking that nothing lacks one. */
async function readLabels(page: Page) {
  const entries = (await call<Entry[]>(page, "snapshot")).filter(
    ({ offPage, component }) =>
      !offPage && component !== "more" && component !== "closed",
  );
  expect(entries.length).toBeGreaterThan(0);
  const unnamed = entries.filter(({ label }) => !label);
  expect(unnamed, page.url()).toEqual([]);
  return entries.map(({ label }) => label);
}

test("an agent can use every page, and asks before it matters", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const page = await guestPage(browser);
  await provideModelContext(page);
  const heading = (name: string) =>
    expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  const prompts: string[] = [];
  let answer = false;
  page.on("dialog", async (dialog) => {
    prompts.push(dialog.message());
    await (answer ? dialog.accept() : dialog.dismiss());
  });

  for (const [path, title] of [
    ["/privacy", "Gizlilik politikası"],
    ["/terms", "Kullanım koşulları"],
  ] as const) {
    await page.goto(path);
    await heading(title);
    expect(await readLabels(page)).toContain("Giriş sayfası");
  }
  await page.goto("/login");
  await heading("Giriş yap");
  await readLabels(page);
  await run(page, [
    ["E-posta", "setValue", agentOwner.email],
    ["Parola", "setValue", password],
  ]);
  expect(JSON.stringify(await call(page, "snapshot"))).not.toContain(password);
  await run(page, [["Giriş yap", "press"]]);
  await heading("Sınav yap");

  expect(await readLabels(page)).toEqual(
    expect.arrayContaining(["Kurum", "Sınıflar", "Hesap"]),
  );
  await run(page, [["Sınıflar", "press"]]);
  await heading("Sınıflar");
  await run(page, [["Sınıf ekle", "press"]]);
  await readLabels(page);
  await run(page, [
    ["Sınıf adı", "setValue", "7-C"],
    ["Kaydet", "press"],
  ]);
  await expect(page.getByRole("link", { name: "7-C" })).toBeVisible();
  await readLabels(page);
  await run(page, [["7-C (aç)", "press"]]);
  await heading("7-C");
  await run(page, [["Öğrenci ekle", "press"]]);
  await run(page, [
    ["Ad", "setValue", "Deniz"],
    ["Soyad", "setValue", "Arslan"],
    ["Öğrenci numarası (isteğe bağlı)", "setValue", "12"],
    ["Kaydet", "press"],
  ]);
  await expect(page.getByRole("link", { name: "Deniz Arslan" })).toBeVisible();
  await readLabels(page);

  await run(page, [["Öğrenci listesi yapıştır", "press"]]);
  await heading("Toplu öğrenci ekle");
  const list = "Öğrenci listesi";
  await run(page, [[list, "setValue", "Ece\tKurt\t\t41\nEfe"]]);
  await expect(page.getByText("2. satır (Soyad eksik)")).toBeVisible();
  await expect(page.getByRole("button", { name: "2 öğrenciyi ekle" })).toBeDisabled();
  await run(page, [[list, "setValue", "Ece\tKurt\t\t41\nEfe\tAk\t7-D"]]);
  await expect(page.getByText("yeni oluşturulacak: 7-D")).toBeVisible();
  await run(page, [["Numara", "setValue", "Boş bırak"]]);
  await run(page, [["Numara", "setValue", "4. sütun: 41"]]);
  await readLabels(page);
  await run(page, [["2 öğrenciyi ekle", "press"]]);
  await expect(page.getByText("2 öğrenci eklendi.")).toBeVisible();
  await run(page, [["Sınıflar", "press"]]);
  await heading("Sınıflar");
  await expect(page.getByRole("link", { name: "7-D" })).toBeVisible();
  await run(page, [["7-C (aç)", "press"]]);
  await expect(page.getByRole("link", { name: "Ece Kurt" })).toBeVisible();

  await run(page, [["Sorular", "press"]]);
  await heading("Sorular");
  await run(page, [["Alan ekle", "press"]]);
  await run(page, [
    ["Alan adı", "setValue", "Tarih"],
    ["Kaydet", "press"],
  ]);
  await expect(page.getByRole("treeitem", { name: "Tarih" })).toBeVisible();
  const tree = "Alanlar, dersler ve konular";
  await run(page, [[tree, "setValue", "Tarih 0 soru"]]);
  await expect(page.getByText("Henüz soru yok.")).toBeVisible();
  await readLabels(page);
  await run(page, [["Ders ekle Tarih", "press"]]);
  await run(page, [
    ["Ders adı", "setValue", "Yakın çağ"],
    ["Kaydet", "press"],
  ]);
  await expect(page.getByRole("treeitem", { name: "Tarih" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);

  for (const text of ["Cumhuriyet ne zaman ilan edildi?", "TBMM ne zaman açıldı?"]) {
    await run(page, [["Sorular", "press"]]);
    await heading("Sorular");
    await run(page, [["Soru ekle", "press"]]);
    await heading("Yeni soru");
    await run(page, [["Ölçüt ekle", "press"]]);
    await run(page, [
      ["Alan, ders ya da konu", "setValue", "Tarih › Yakın çağ"],
      ["Soru metni", "setValue", text],
      ["1. ölçütün adı", "setValue", "Doğru yıl"],
    ]);
    await readLabels(page);
    await run(page, [["Soruyu kaydet", "press"]]);
    await expect(page.getByRole("link", { name: text })).toBeVisible();
  }
  await readLabels(page);
  await run(page, [["Soru ekle", "press"]]);
  await heading("Yeni soru");
  await run(page, [["Soru türü", "setValue", "Sayı sorusu"]]);
  await run(page, [
    ["Metne sayı ekle", "press"],
    ["En küçük sayı", "setValue", 1923],
    ["En büyük sayı", "setValue", 1938],
  ]);
  await expect(page.getByLabel("Soru metni")).toHaveValue("{sayı}");
  await run(page, [["Soru metni", "setValue", "{sayı} yılında ne oldu?"]]);
  await readLabels(page);
  await run(page, [["Soruyu kaydet", "press"]]);
  await expect(
    page.getByRole("link", { name: "1923–1938 yılında ne oldu?" }),
  ).toBeVisible();

  await run(page, [["Sorular", "press"]]);
  await heading("Sorular");
  await run(page, [["Liste yapıştır", "press"]]);
  await run(page, [["Soru listesi yapıştır", "press"]]);
  await heading("Toplu soru ekle");
  await run(page, [["Soru listesi", "setValue", "Osmanlı\tKuruluş ne zaman?"]]);
  await expect(page.getByText("1. satır (Alan ve ders eksik)")).toBeVisible();
  await run(page, [
    ["Alan", "setValue", "Elle yaz"],
    ["Ders", "setValue", "1. sütun: Osmanlı"],
    ["Konu", "setValue", "Boş bırak"],
  ]);
  await run(page, [["Tüm soruların alanı", "setValue", "Tarih"]]);
  await expect(page.getByText("yeni oluşturulacak: Tarih › Osmanlı")).toBeVisible();
  await readLabels(page);
  await run(page, [["1 soruyu ekle", "press"]]);
  await expect(page.getByText("1 soru eklendi.")).toBeVisible();

  // This page has a second link called Sorular.
  await run(page, [["Sınavlar", "press"]]);
  await heading("Sınavlar");
  await run(page, [["Sorular", "press"]]);
  await heading("Sorular");
  await run(page, [["Soru seti ekle", "press"]]);
  await heading("Yeni soru seti");
  await run(page, [["Ölçüt ekle 1. soru", "press"]]);
  await readLabels(page);
  await run(page, [
    ["Setin adı (isteğe bağlı)", "setValue", "Lozan"],
    ["1. soru metni", "setValue", "Lozan ne zaman imzalandı?"],
    ["1. soru, 1. ölçütün adı", "setValue", "Doğru yıl"],
    ["2. soru metni", "setValue", "Kim imzaladı?"],
    ["Seti kaydet", "press"],
  ]);
  await expect(page.getByRole("link", { name: "Lozan" })).toBeVisible();
  await readLabels(page);
  await run(page, [["Lozan (aç)", "press"]]);
  await heading("Soru setini düzenle");
  await expect(page.getByLabel("2. soru metni")).toBeVisible();
  await readLabels(page);
  await run(page, [["Sorular", "press"]]);
  await heading("Sorular");
  await run(page, [["Liste yapıştır", "press"]]);
  await run(page, [["Soru seti listesi yapıştır", "press"]]);
  await heading("Toplu soru seti ekle");
  await run(page, [
    ["Cevaplar da var", "setChecked", false],
    ["Soru seti listesi", "setValue", "Sevr nedir?\tNeden uygulanmadı?"],
  ]);
  await expect(page.getByText("Her satır 2 soruluk bir set.")).toBeVisible();
  await run(page, [["1. sütun: Sevr nedir?", "setValue", "Kullanma"]]);
  await expect(page.getByText("Bir sette en az 2 soru olmalı")).toBeVisible();
  await run(page, [["1. sütun: Sevr nedir?", "setValue", "Soru"]]);
  await run(page, [["Alan", "setValue", "Tarih"]]);
  await run(page, [["Ders", "setValue", "Yakın çağ"]]);
  await readLabels(page);
  await run(page, [["1 seti ekle", "press"]]);
  await expect(page.getByText("1 soru seti eklendi.")).toBeVisible();

  await run(page, [["Sınavlar", "press"]]);
  await heading("Sınavlar");
  await run(page, [["Sınav hazırla", "press"]]);
  await run(page, [
    ["Sınav adı", "setValue", "Tarih sözlüsü"],
    ["Kaydet", "press"],
  ]);
  await heading("Sınav taslağı");
  // The minimums are off until the exam's rule turns them on.
  await run(page, [["En düşük puan uygula", "setChecked", true]]);
  await run(page, [["Bölüm ekle", "press"]]);
  await run(page, [["Soru ekle 1. bölüm", "press"]]);
  await run(page, [
    ["7-C", "setChecked", true],
    ["1. bölüm, 1. soru en düşük puanı", "setValue", 1],
    ["1. bölüm, 1. soru en yüksek puanı", "setValue", 2],
    ["Soru seç 1. bölüm, 1. soru", "press"],
  ]);
  await expect(page.getByRole("dialog")).toBeVisible();
  await readLabels(page);
  await run(page, [
    ["Cumhuriyet ne zaman ilan edildi?", "setChecked", true],
    ["TBMM ne zaman açıldı?", "setChecked", true],
    ["Tamam", "press"],
  ]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("2 soru seçili")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "7-C" })).toBeChecked();

  await run(page, [["Diğer soru türleri 1. bölüm", "press", "Soru seti"]]);
  await run(page, [
    ["1. bölüm, 2–4. soru: setteki soru sayısı", "setValue", "2"],
  ]);
  await run(page, [
    ["1. bölüm, 2. soru en yüksek puanı: hazır değerler", "press", "5 puan"],
  ]);
  await expect(
    page.getByLabel("1. bölüm, 2. soru en yüksek puanı", { exact: true }),
  ).toHaveValue("5");
  await run(page, [
    ["1. bölüm, 3. soru en yüksek puanı", "setValue", 1],
    ["Soru seti seç 1. bölüm, 2–3. soru", "press"],
  ]);
  await expect(page.getByRole("dialog")).toBeVisible();
  await readLabels(page);
  await run(page, [
    ["Lozan", "setChecked", true],
    ["Sevr nedir?", "setChecked", true],
    ["Tamam", "press"],
  ]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("2 soru seti seçili")).toBeVisible();
  await expect(page.getByText("Toplam 8 puan")).toBeVisible();
  await readLabels(page);
  // The rest of this test runs the exam without them.
  await run(page, [["Seçenekler 1. bölüm, 2–3. soru", "press", "Kaldır"]]);
  await run(page, [["Soru ekle 1. bölüm", "press"]]);
  await run(page, [
    ["1. bölüm, 2. soru en yüksek puanı", "setValue", 2],
    ["Soru seç 1. bölüm, 2. soru", "press"],
  ]);
  await expect(page.getByRole("dialog")).toBeVisible();
  await run(page, [
    ["1923–1938 yılında ne oldu?", "setChecked", true],
    ["Tamam", "press"],
  ]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await run(page, [["Diğer soru türleri 1. bölüm", "press", "Sabit soru"]]);
  await run(page, [
    ["1. bölüm, 3. soru başlığı", "setValue", "Anlatım"],
    ["1. bölüm, 3. soru en yüksek puanı", "setValue", 2],
  ]);
  await expect(page.getByText("2. soruya bağlı.")).toBeVisible();
  await run(page, [["Diğer soru türleri 1. bölüm", "press", "Sayı sorusu"]]);
  await run(page, [
    ["1. bölüm, 4. soru metni", "setValue", "{sayı}. sayfayı okuyun"],
    ["1. bölüm, 4. soru, en küçük sayı", "setValue", 1],
    ["1. bölüm, 4. soru, en büyük sayı", "setValue", 604],
  ]);
  await readLabels(page);
  // The rest of this test runs the exam without it.
  await run(page, [["Seçenekler 1. bölüm, 4. soru", "press", "Kaldır"]]);

  // Creating the exam can't be undone, so the person decides.
  await run(page, [["Sınavı oluştur", "press"]]);
  await expect(page.getByRole("alertdialog")).toBeVisible();
  const confirmCreate = "Evet, oluştur";
  const refused = await act(page, [[confirmCreate, "press"]]);
  expect(refused.ok).toBe(false);
  expect(prompts.at(-1)).toContain("“Tarih sözlüsü” sınavını oluşturur");
  await expect(page.getByText("artık düzenlenemez")).toHaveCount(0);
  if (!(await page.getByRole("alertdialog").isVisible())) {
    await run(page, [["Sınavı oluştur", "press"]]);
    await expect(page.getByRole("alertdialog")).toBeVisible();
  }
  answer = true;
  await run(page, [[confirmCreate, "press"]]);
  await expect(page.getByText("artık düzenlenemez")).toBeVisible();
  await readLabels(page);
  await run(page, [["Çoğalt Tarih sözlüsü", "press"]]);
  await run(page, [
    ["Yeni sınavın adı", "setValue", "Tarih sözlüsü 2"],
    ["Kaydet", "press"],
  ]);
  await heading("Sınav taslağı");
  await expect(page.getByText("Toplam 6 puan")).toBeVisible();

  await run(page, [["Sınav yap", "press"]]);
  await heading("Sınav yap");
  // The only exam is picked by itself, and the class is sorted by name.
  await expect(page.getByRole("heading", { name: "Tarih sözlüsü" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Başlat Ece Kurt" }),
  ).toBeVisible();
  await readLabels(page);
  await run(page, [["Sonrakine geç", "press"]]);
  await run(page, [["Başlat Deniz Arslan", "press"]]);
  await heading("Deniz Arslan");
  await expect(page.getByLabel("Not")).toBeVisible();
  const asked = prompts.length;
  // The old question takes no score while it's being replaced, and a note still
  // waiting to be saved goes with it.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/reroll", async (route) => {
    await held;
    await route.continue();
  });
  await page.getByLabel("Not").fill("Eski soru");
  await run(page, [["Başka soru çek", "press"]]);
  expect(prompts).toHaveLength(asked + 1);
  const late = await act(page, [["Doğru yıl", "setValue", "Evet"]]);
  await page.waitForTimeout(600);
  release();
  await expect(page.getByLabel("Not")).toHaveValue("");
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(late.ok).toBe(false);
  await run(page, [["Doğru yıl", "setValue", "Hayır"]]);
  await expect(page.getByText("Toplam: 1 / 6")).toBeVisible();
  await run(page, [
    ["Doğru yıl", "setValue", "Evet"],
    ["Not", "setValue", "Güzel"],
  ]);
  await expect(page.getByText("Toplam: 2 / 6")).toBeVisible();
  await readLabels(page);

  // The same goes for a number, although the question stays.
  await run(page, [["Sonraki", "press"]]);
  const question = page.getByText(/^19\d\d yılında ne oldu\?$/);
  const before = (await question.textContent())!;
  release = () => {};
  const heldNumber = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/replace-number", async (route) => {
    await heldNumber;
    await route.continue();
  });
  await page.getByLabel("Not").fill("Eski sayı");
  await run(page, [["Başka sayı çek", "press"]]);
  expect(prompts).toHaveLength(asked + 2);
  expect(prompts.at(-1)).toContain("Sorudaki sayıyı değiştirir.");
  await page.waitForTimeout(600);
  release();
  await expect(question).not.toHaveText(before);
  await expect(page.getByLabel("Not")).toHaveValue("");
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await page.reload();
  await bridgeReady(page);
  // It opens at the first question without a score.
  await expect(question).not.toHaveText(before);
  await expect(page.getByLabel("Not")).toHaveValue("");
  await run(page, [["Puan", "setValue", "2"]]);
  await expect(page.getByText("Toplam: 4 / 6")).toBeVisible();
  await run(page, [["Sonraki", "press"]]);
  await expect(page.getByText("Anlatım", { exact: true })).toBeVisible();
  await run(page, [["Puan", "setValue", "1,5"]]);
  await expect(page.getByText("Toplam: 5,5 / 6")).toBeVisible();
  await readLabels(page);
  await run(page, [["Sınavı bitir", "press"]]);
  await run(page, [["Evet, bitir", "press"]]);
  expect(prompts).toHaveLength(asked + 3);
  // Finishing leads back to the main page.
  await heading("Sınav yap");
  await readLabels(page);

  await run(page, [["Sonuçlar", "press"]]);
  await heading("Sonuçlar");
  await expect(page.getByRole("table")).toBeVisible();
  await readLabels(page);

  await run(page, [["Tarih sözlüsü , Deniz Arslan", "press"]]);
  await expect(page.getByText("Bitti")).toBeVisible();
  await readLabels(page);

  await run(page, [["Deniz Arslan", "press"]]);
  await heading("Deniz Arslan");
  await expect(
    page.getByRole("table", { name: "Gördüğü sorular" }),
  ).toBeVisible();
  // Refused, so that the result is still there to delete by itself.
  await run(page, [["Sınavlar", "press"]]);
  await heading("Sınavlar");
  await run(page, [["Tarih sözlüsü (aç)", "press"]]);
  await heading("Tarih sözlüsü");
  await expect(page.getByRole("button", { name: "Sonuçları sil" })).toBeVisible();
  await readLabels(page);
  await run(page, [["Sonuçları sil", "press"]]);
  await expect(page.getByRole("alertdialog")).toContainText("1 sonucu");
  answer = false;
  expect((await act(page, [["Evet, hepsini sil", "press"]])).ok).toBe(false);
  answer = true;
  expect(prompts.at(-1)).toContain("Bütün sonuçlar silinsin mi?");
  await page.goto("/results");
  await bridgeReady(page);
  await run(page, [["Deniz Arslan", "press"]]);
  await heading("Deniz Arslan");
  await expect(page.getByRole("button", { name: /^Sil / })).toBeVisible();
  const labels = await readLabels(page);
  const removeResult = labels.find((label) => label?.startsWith("Sil "))!;
  await run(page, [[removeResult, "press"]]);
  await run(page, [["Evet, sil", "press"]]);
  expect(prompts.at(-1)).toContain("Sonuç silinsin mi?");
  await expect(page.getByText("Henüz sınav yok.")).toBeVisible();
  await run(page, [["Sorular", "press"]]);
  await heading("Sorular");
  await run(page, [["TBMM ne zaman açıldı? (aç)", "press"]]);
  await heading("Soruyu düzenle");
  await expect(page.getByLabel("Soru metni")).toBeVisible();
  await readLabels(page);

  await run(page, [["Hesap", "press"]]);
  await run(page, [["Ayarlar", "press"]]);
  await heading("Ayarlar");
  await readLabels(page);
  await run(page, [
    ["Ad soyad", "setValue", "Umut Ak"],
    ["Kaydet", "press"],
  ]);
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await run(page, [["Tema", "setValue", "Koyu"]]);
  await expect(page.getByRole("radio", { name: "Koyu" })).toBeChecked();
  await run(page, [["Tema", "setValue", "Açık"]]);

  // Inviting needs a person too, and the link lets anyone in, so it's redacted.
  await run(page, [["Üyeler", "press"]]);
  await heading("Umbrella üyeleri");
  await run(page, [
    ["Davet edilecek e-posta", "setValue", "someone@example.com"],
    ["Davet oluştur", "press"],
  ]);
  expect(prompts.at(-1)).toContain("kuruma davet eder");
  await expect(
    page.getByLabel("Davet bağlantısı: someone@example.com"),
  ).toBeVisible();
  await readLabels(page);
  expect(JSON.stringify(await call(page, "snapshot"))).not.toContain("/invite/");

  const link = await page
    .getByLabel("Davet bağlantısı: someone@example.com")
    .inputValue();
  const guest = await guestPage(browser);
  await signUp(guest, link, "someone@example.com");
  await expect(guest.getByRole("heading", { name: "Sınav yap" })).toBeVisible();
  await guest.context().close();
  await page.reload();
  await bridgeReady(page);
  await expect(
    page.getByRole("button", { name: "Parola sıfırla someone@example.com" }),
  ).toBeVisible();
  await run(page, [["Parola sıfırla someone@example.com", "press"]]);
  await run(page, [["Evet, bağlantı oluştur", "press"]]);
  expect(prompts.at(-1)).toContain("tek kullanımlık bir bağlantı");
  const resetField = page.getByLabel(
    "Parola sıfırlama bağlantısı: someone@example.com",
  );
  await expect(resetField).toBeVisible();
  await readLabels(page);
  expect(JSON.stringify(await call(page, "snapshot"))).not.toContain(
    "/reset-password/",
  );

  await page.goto(await resetField.inputValue());
  await heading("Yeni parola belirleyin");
  await bridgeReady(page);
  await readLabels(page);
  await run(page, [
    ["Parola", "setValue", "set-by-an-agent"],
    ["Parolayı kaydet", "press"],
  ]);
  await heading("Parolanız değişti");
  await readLabels(page);
  await page.context().close();
});
