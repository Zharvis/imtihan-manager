import { expect, test, type Browser, type Page } from "@playwright/test";
import { baseURL, password, screenOwner } from "./config.js";
import { guestPage } from "./helpers.js";

async function send(page: Page, method: string, path: string, data?: unknown) {
  const res = await page.request.fetch(`/api${path}`, {
    method,
    data,
    headers: { origin: baseURL },
  });
  expect(res.ok(), `${method} ${path}: ${await res.text()}`).toBe(true);
  return res.json();
}

/** An exam with single slots worth 8, 2 and 1 points, then a set of two. */
async function startExam(page: Page) {
  const { id: classId } = await send(page, "POST", "/classes", { name: "9-A" });
  const { id: studentId } = await send(page, "POST", "/students", {
    firstName: "Ayşe",
    lastName: "Yılmaz",
    classId,
  });
  const { id: placeId } = await send(page, "POST", "/places", {
    name: "Fen",
    parentId: null,
  });
  const slots: object[] = [];
  for (const [maxPoints, text] of [
    [8, "Birinci"],
    [2, "İkinci"],
    [1, "Üçüncü"],
  ] as const) {
    const { id } = await send(page, "POST", "/questions", { placeId, text });
    slots.push({ minPoints: 0, maxPoints, questionIds: [id] });
  }
  const { id: setId } = await send(page, "POST", "/question-sets", {
    placeId,
    title: "Set",
    questions: [{ text: "Setin ilki" }, { text: "Setin ikincisi" }],
  });
  const one = { minPoints: 0, maxPoints: 1 };
  slots.push({ linkedPoints: [one, one], setIds: [setId] });
  const { id: examId } = await send(page, "POST", "/exams", { title: "Fen" });
  await send(page, "PUT", `/exams/${examId}`, {
    title: "Fen",
    classIds: [classId],
    sections: [{ title: "Bölüm", slots }],
  });
  await send(page, "POST", `/exams/${examId}/create`);
  const { id } = await send(page, "POST", "/attempts", { examId, studentId });
  await page.goto(`/attempts/${id}`);
}

async function signIn(browser: Browser) {
  const page = await guestPage(browser);
  await page.goto("/login");
  await page.getByLabel("E-posta").fill(screenOwner.email);
  await page.getByRole("textbox", { name: "Parola" }).fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page.getByRole("heading", { name: "Sınav yap" })).toBeVisible();
  return page;
}

test("opening a question draws it, and many points get a slider", async ({
  browser,
}) => {
  const page = await signIn(browser);
  await startExam(page);

  await expect(page.getByText("Birinci", { exact: true })).toBeVisible();
  // The rest wait until they're opened.
  await expect(page.getByRole("button", { name: "çekilmedi" })).toHaveCount(4);

  const slider = page.getByRole("slider", { name: "Puan" });
  const total = page.getByText(/^Toplam:/);
  const first = page.getByRole("button", { name: /^1\. soru/ });
  await expect(slider).toHaveAttribute("aria-valuetext", "puanlanmadı");
  // Pressing the thumb where it is gives 0, which isn't the same as no score.
  const track = (await page
    .locator('[data-slot="slider-control"]')
    .boundingBox())!;
  const y = track.y + track.height / 2;
  await page.mouse.click(track.x + 8, y);
  await expect(first).toHaveText("1. soru (0/8)");
  // A drag saves once, on release.
  let saves = 0;
  page.on("request", (request) => {
    if (request.method() === "PATCH") saves++;
  });
  await page.mouse.move(track.x + 8, y);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width / 4, y, { steps: 4 });
  await page.mouse.move(track.x + track.width / 2, y, { steps: 4 });
  await expect(first).toHaveText("1. soru (0/8)");
  await page.mouse.up();
  await expect(total).toHaveText("Toplam: 4 / 13");
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  expect(saves).toBe(1);
  await slider.press("ArrowRight");
  await expect(total).toHaveText("Toplam: 4,5 / 13");
  await page.getByRole("button", { name: "Puan: 0" }).click();
  await expect(first).toHaveText("1. soru (0/8)");
  await slider.press("End");
  await expect(total).toHaveText("Toplam: 8 / 13");

  // One press for the next question, and few points still get buttons.
  await page.getByRole("button", { name: "Sonraki" }).click();
  await expect(page.getByText("İkinci", { exact: true })).toBeVisible();
  await expect(slider).toHaveCount(0);
  await page.getByRole("radio", { name: "1,5" }).click();

  // A failed draw is shown and can be repeated.
  await page.route("**/draw", (route) => route.abort());
  await page.getByRole("button", { name: "Sonraki" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.unroute("**/draw");
  await page.getByRole("button", { name: "Soru çek", exact: true }).click();
  await expect(page.getByText("Üçüncü", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);

  // A set opens at its first question, whichever is pressed.
  await page.getByRole("button", { name: "5. soru (çekilmedi)" }).click();
  await expect(page.getByText("Setin ilki")).toBeVisible();
  await expect(page.getByText("setin 1/2. sorusu")).toBeVisible();
  await page.reload();
  await expect(total).toHaveText("Toplam: 9,5 / 13");
  await page.context().close();
});

test("only the number of a question is replaced", async ({ browser }) => {
  const page = await signIn(browser);
  const { id: classId } = await send(page, "POST", "/classes", { name: "9-C" });
  const { id: studentId } = await send(page, "POST", "/students", {
    firstName: "Ece",
    lastName: "Kaya",
    classId,
  });
  const { id: setId } = await send(page, "POST", "/question-sets", {
    questions: [
      {
        type: "number",
        text: "{sayı}. sureyi oku",
        modelAnswer: "Mushafta {sayı}. sırada",
        minNumber: 113,
        maxNumber: 114,
      },
      { text: "Anlamını söyle" },
    ],
  });
  const { id: examId } = await send(page, "POST", "/exams", { title: "Sure" });
  const points = { minPoints: 0, maxPoints: 2 };
  await send(page, "PUT", `/exams/${examId}`, {
    title: "Sure",
    classIds: [classId],
    sections: [
      {
        title: "Bölüm",
        slots: [{ linkedPoints: [points, points], setIds: [setId] }],
      },
    ],
  });
  await send(page, "POST", `/exams/${examId}/create`);
  await page.goto(`/exams/${examId}`);
  await expect(page.getByText("113–114. sureyi oku")).toBeVisible();
  const { id } = await send(page, "POST", "/attempts", { examId, studentId });
  await page.goto(`/attempts/${id}`);

  const question = page.getByText(/^11[34]\. sureyi oku$/);
  const before = (await question.textContent())!;
  const other = before.startsWith("113") ? "114" : "113";
  await expect(
    page.getByText(`Mushafta ${before.slice(0, 3)}. sırada`),
  ).toBeVisible();
  // Named by its first question, the set has nothing to add to it.
  await expect(page.getByText("Soru seti:")).toHaveCount(0);
  const replace = page.getByRole("button", { name: "Başka sayı çek" });
  const second = page.getByRole("button", { name: /^2\. soru/ });
  await second.click();
  await expect(replace).toHaveCount(0);
  await expect(page.getByText("Soru seti: 113–114. sureyi oku")).toBeVisible();
  await page.getByRole("radio", { name: "2", exact: true }).click();
  await page.getByRole("button", { name: "Önceki" }).click();
  await page.reload();
  await expect(second).toHaveText("2. soru (2/2)");
  await expect(question).toHaveText(before);

  // A score or a note is only lost after asking.
  await page.getByRole("radio", { name: "1", exact: true }).click();
  await page.getByLabel("Not").fill("Uzun");
  await replace.click();
  await expect(page.getByRole("alertdialog")).toContainText("puan ve not silinir");
  await page.getByRole("button", { name: "Vazgeç" }).click();
  await expect(question).toHaveText(before);
  await replace.click();
  await page.getByRole("button", { name: "Evet, değiştir" }).click();
  await expect(question).toHaveText(`${other}. sureyi oku`);
  await expect(page.getByLabel("Not")).toHaveValue("");
  await expect(page.getByText("Toplam: 2 / 4")).toBeVisible();
  await expect(second).toHaveText("2. soru (2/2)");

  await replace.click();
  await expect(page.getByRole("alert")).toContainText(
    "Bu soru için çekilecek başka sayı kalmadı.",
  );
  await expect(question).toHaveText(`${other}. sureyi oku`);
  await page.getByRole("radio", { name: "1", exact: true }).click();
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await page.getByRole("button", { name: "Sınavı bitir" }).click();
  await page.getByRole("button", { name: "Evet, bitir" }).click();
  await expect(page.getByText(`${other}. sureyi oku`)).toBeVisible();
  await expect(
    page.getByText(`Değiştirilen sayılar: ${before.slice(0, 3)}`),
  ).toBeVisible();
  await page.getByRole("link", { name: "Ece Kaya" }).click();
  await expect(
    page
      .getByRole("table", { name: "Gördüğü sorular" })
      .getByText("113–114. sureyi oku")
      .first(),
  ).toBeVisible();
  await page.context().close();
});

test("a slot's minimum is set in the draft and starts its scores", async ({
  browser,
}) => {
  const page = await signIn(browser);
  const { id: classId } = await send(page, "POST", "/classes", { name: "9-B" });
  const { id: studentId } = await send(page, "POST", "/students", {
    firstName: "Can",
    lastName: "Demir",
    classId,
  });
  const questionIds: string[] = [];
  for (const question of [
    { text: "Oku" },
    { text: "Anlat", criteria: [{ kind: "scale", label: "Akıcılık" }] },
  ]) {
    const { id } = await send(page, "POST", "/questions", question);
    questionIds.push(id);
  }
  const { id: setId } = await send(page, "POST", "/question-sets", {
    questions: [{ text: "Setin başı" }, { text: "Setin sonu" }],
  });
  const { id: examId } = await send(page, "POST", "/exams", { title: "Okuma" });
  const points = { minPoints: 0, maxPoints: null };
  await send(page, "PUT", `/exams/${examId}`, {
    title: "Okuma",
    classIds: [classId],
    sections: [
      {
        title: "Bölüm",
        slots: [
          ...questionIds.map((id) => ({ ...points, questionIds: [id] })),
          { linkedPoints: [points, points], setIds: [setId] },
        ],
      },
    ],
  });

  await page.goto(`/exams/${examId}`);
  const field = (slot: number, which: "düşük" | "yüksek") =>
    page.getByLabel(`1. bölüm, ${slot}. soru en ${which} puanı`, {
      exact: true,
    });
  const quick = (slot: number, value: number) =>
    page
      .getByRole("button", {
        name: `1. bölüm, ${slot}. soru en yüksek puanı: ${value}`,
        exact: true,
      })
      .click();
  await expect(field(1, "düşük")).toHaveValue("0");
  await quick(1, 5);
  await expect(field(1, "yüksek")).toHaveValue("5");
  await field(1, "düşük").fill("5");
  await field(1, "düşük").blur();
  await quick(2, 10);
  await field(2, "düşük").fill("5");
  await field(2, "düşük").blur();
  for (const slot of [3, 4]) await quick(slot, 15);
  await field(4, "düşük").fill("14,5");
  await field(4, "düşük").blur();
  await expect(page.getByText("Toplam 45 puan")).toBeVisible();
  const create = page.getByRole("button", { name: "Sınavı oluştur" });
  await create.click();
  await expect(page.getByRole("alert")).toContainText(
    "1. bölümün 1. sorusu için en düşük puan, en yüksek puandan küçük olmalı.",
  );
  // The quick options leave the minimum alone, and a copy keeps both.
  await quick(1, 20);
  await expect(field(1, "düşük")).toHaveValue("5");
  await page.getByRole("button", { name: "Çoğalt 1. bölüm, 1. soru" }).click();
  await expect(field(2, "düşük")).toHaveValue("5");
  await expect(field(2, "yüksek")).toHaveValue("20");
  await page.getByRole("button", { name: "Kaldır 1. bölüm, 2. soru" }).click();
  // An emptied minimum is 0.
  await field(3, "düşük").fill("");
  await create.click();
  await page.getByRole("button", { name: "Evet, oluştur" }).click();
  await expect(page.getByText("artık düzenlenemez")).toBeVisible();
  await expect(page.getByText("5–20 puan")).toBeVisible();
  await expect(page.getByText("15 + 14,5–15 puan")).toBeVisible();

  const { id } = await send(page, "POST", "/attempts", { examId, studentId });
  await page.goto(`/attempts/${id}`);
  await expect(page.getByText("· 5–20 puan")).toBeVisible();
  const slider = page.getByRole("slider", { name: "Puan" });
  await expect(slider).toHaveAttribute("aria-valuetext", "puanlanmadı");
  await expect(page.getByText("4 soru puanlanmadı")).toBeVisible();
  await page.getByRole("button", { name: "Puan: 5", exact: true }).click();
  const total = page.getByText(/^Toplam:/);
  await expect(total).toHaveText("Toplam: 5 / 60");
  await slider.press("ArrowRight");
  await expect(total).toHaveText("Toplam: 5,5 / 60");

  // A wrong answer earns the minimum, and a half-right one half of the rest.
  await page.getByRole("button", { name: "Sonraki" }).click();
  await expect(page.getByText("Anlat", { exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "%0", exact: true }).click();
  await expect(page.getByText("Puan: 5 / 10")).toBeVisible();
  await page.getByRole("radio", { name: "%50" }).click();
  await expect(page.getByText("Puan: 7,5 / 10")).toBeVisible();

  // The buttons stand for the range, not for everything below the maximum.
  await page.getByRole("button", { name: "Sonraki" }).click();
  await page.getByRole("button", { name: "Puan: 0", exact: true }).click();
  await page.getByRole("button", { name: "Sonraki" }).click();
  await expect(
    page.getByRole("radiogroup", { name: "Puan" }).getByRole("radio"),
  ).toHaveText(["14,5", "15"]);
  await page.getByRole("radio", { name: "14,5" }).click();
  await expect(total).toHaveText("Toplam: 27,5 / 60");
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await page.getByRole("button", { name: "Sınavı bitir" }).click();
  await page.getByRole("button", { name: "Evet, bitir" }).click();

  const result = page.getByRole("article").filter({ hasText: "Anlat" });
  await expect(result.getByText("7,5 / 10")).toBeVisible();
  const lowest = result.getByText("5–", { exact: true });
  await expect(lowest).toBeVisible();
  const heading = (name: string) =>
    expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await heading("3. soru · 15 puan");
  await heading("4. soru · 14,5–15 puan");
  await page.emulateMedia({ media: "print" });
  await expect(lowest).toBeHidden();
  await heading("4. soru · 15 puan");
  await expect(result.getByText("7,5 / 10")).toBeVisible();
  await page.context().close();
});

test("a fixed slot follows its question, and is cleared with it", async ({
  browser,
}) => {
  const page = await signIn(browser);
  const { id: classId } = await send(page, "POST", "/classes", { name: "9-D" });
  const { id: studentId } = await send(page, "POST", "/students", {
    firstName: "Elif",
    lastName: "Şahin",
    classId,
  });
  const questionIds: string[] = [];
  for (const text of ["Fatiha'yı oku", "İhlas'ı oku"]) {
    questionIds.push((await send(page, "POST", "/questions", { text })).id);
  }
  const { id: setId } = await send(page, "POST", "/question-sets", {
    title: "Ayet",
    questions: [{ text: "Ayeti oku" }, { text: "Ayeti açıkla" }],
  });
  const { id: examId } = await send(page, "POST", "/exams", { title: "Kıraat" });
  const points = { minPoints: 0, maxPoints: 2 };
  await send(page, "PUT", `/exams/${examId}`, {
    title: "Kıraat",
    classIds: [classId],
    sections: [
      {
        title: "Bölüm",
        slots: [
          { ...points, questionIds },
          { linkedPoints: [points, points], setIds: [setId] },
        ],
      },
    ],
  });

  // What it belongs to follows from where it is.
  await page.goto(`/exams/${examId}`);
  await page.getByRole("button", { name: "Sabit soru ekle 1. bölüm" }).click();
  const fixed = page.getByRole("group", { name: /sabit soru$/ });
  await expect(fixed).toContainText("2–3. sorulardaki sete bağlı.");
  await page.getByRole("button", { name: "Yukarı 1. bölüm, 4. soru" }).click();
  await expect(fixed).toContainText("1. soruya bağlı.");
  await page.getByRole("button", { name: "Yukarı 1. bölüm, 2. soru" }).click();
  await expect(fixed).toContainText("Başka soruya bağlı değil.");
  await page.getByRole("button", { name: "Aşağı 1. bölüm, 1. soru" }).click();
  await page
    .getByRole("button", { name: "1. bölüm, 2. soru en yüksek puanı: 5" })
    .click();
  const create = page.getByRole("button", { name: "Sınavı oluştur" });
  await create.click();
  await expect(page.getByRole("alert")).toContainText(
    "1. bölümün 2. sorusu için başlık yazın.",
  );
  await page.getByLabel("1. bölüm, 2. soru başlığı").fill("Tecvid");
  await page.getByRole("button", { name: "Çoğalt 1. bölüm, 2. soru" }).click();
  await page.getByLabel("1. bölüm, 3. soru başlığı").fill("Mahreç");
  await expect(fixed.last()).toContainText("1. soruya bağlı.");
  await create.click();
  await page.getByRole("button", { name: "Evet, oluştur" }).click();
  await expect(page.getByText("artık düzenlenemez")).toBeVisible();
  await expect(page.getByText("5 puan · sabit soru")).toHaveCount(2);

  const { id } = await send(page, "POST", "/attempts", { examId, studentId });
  // Its question comes first, as long as that isn't drawn.
  await page.route("**/draw", (route) => route.abort());
  await page.goto(`/attempts/${id}`);
  const slot = (number: number) =>
    page.getByRole("button", { name: new RegExp(`^${number}\\. soru`) });
  const replace = page.getByRole("button", { name: /^Başka/ });
  const question = page.getByText(/^(Fatiha'yı|İhlas'ı) oku$/);
  await expect(page.getByRole("alert")).toBeVisible();
  await slot(3).click();
  await expect(slot(1)).toHaveAttribute("aria-current", "step");
  await page.unroute("**/draw");
  await page.getByRole("button", { name: "Soru çek" }).click();
  await expect(question).toBeVisible();
  const before = (await question.textContent())!;
  await slot(2).click();
  await expect(page.getByText("Tecvid", { exact: true })).toBeVisible();
  await expect(page.getByText(`Soru: ${before}`)).toBeVisible();
  await expect(replace).toHaveCount(0);
  await page.getByRole("radio", { name: "4,5" }).click();
  await expect(slot(2)).toHaveText("2. soru (4,5/5)");

  // A change that couldn't be saved is dropped with the rest.
  await slot(3).click();
  await expect(page.getByText("Mahreç", { exact: true })).toBeVisible();
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await page.route("**/api/attempts/*/draws/*", (route) => route.abort());
  await page.getByLabel("Not").fill("Eski not");
  await page.getByLabel("Not").blur();
  await expect(page.getByRole("alert")).toContainText("kaydedilemedi");
  await page.unroute("**/api/attempts/*/draws/*");

  await slot(1).click();
  await replace.click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "bağlı sabit soruların puan ve notları da silinir",
  );
  await page.getByRole("button", { name: "Vazgeç" }).click();
  await expect(slot(2)).toHaveText("2. soru (4,5/5)");
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/reroll", async (route) => {
    await held;
    await route.continue();
  });
  await replace.click();
  await page.getByRole("button", { name: "Evet, değiştir" }).click();
  // Nothing that belongs to the old question takes a score meanwhile.
  await slot(2).click();
  await expect(page.locator("[inert]").getByLabel("Not")).toBeVisible();
  release();
  await expect(question).not.toHaveText(before);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(slot(2)).toHaveText("2. soru (puanlanmadı)");
  await slot(3).click();
  await expect(page.getByText("Mahreç", { exact: true })).toBeVisible();
  await expect(page.getByText(`Soru: ${before}`)).toHaveCount(0);
  await expect(page.getByLabel("Not")).toHaveValue("");

  await page.reload();
  const total = page.getByText(/^Toplam:/);
  for (const [number, score] of [
    [1, "2"],
    [2, "3"],
    [3, "4"],
    [4, "1"],
    [5, "1"],
  ] as const) {
    await slot(number).click();
    await expect(slot(number)).toHaveAttribute("aria-current", "step");
    await page.getByRole("radio", { name: score, exact: true }).click();
    await expect(slot(number)).toContainText(`(${score}/`);
  }
  await expect(total).toHaveText("Toplam: 11 / 16");
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await page.getByRole("button", { name: "Sınavı bitir" }).click();
  await page.getByRole("button", { name: "Evet, bitir" }).click();
  await expect(
    page.getByRole("article").filter({ hasText: "Tecvid" }),
  ).toContainText("3 / 5");
  await page.getByRole("link", { name: "Elif Şahin" }).click();
  const seen = page.getByRole("table", { name: "Gördüğü sorular" });
  await expect(seen.getByText("Ayeti oku")).toBeVisible();
  await expect(seen.getByText("Tecvid")).toHaveCount(0);
  await page.context().close();
});

/**
 * An attempt with a number question from 1 to 2 or 3 to 4 and its fixed slot,
 * a question of its own, and an untitled set with a fixed slot.
 */
async function startFollowUps(page: Page, className: string) {
  const { id: classId } = await send(page, "POST", "/classes", {
    name: className,
  });
  const { id: studentId } = await send(page, "POST", "/students", {
    firstName: "Naz",
    lastName: "Aydın",
    classId,
  });
  const add = async (question: object): Promise<string> =>
    (await send(page, "POST", "/questions", question)).id;
  const pages = { type: "number", text: "{sayı}. sayfayı oku" };
  const points = { minPoints: 0, maxPoints: 2 };
  const { id: setId } = await send(page, "POST", "/question-sets", {
    questions: [
      { ...pages, text: "{sayı}. sureyi oku", minNumber: 113, maxNumber: 114 },
      { text: "Anlamını söyle" },
    ],
  });
  const { id: examId } = await send(page, "POST", "/exams", { title: "Takip" });
  await send(page, "PUT", `/exams/${examId}`, {
    title: "Takip",
    classIds: [classId],
    sections: [
      {
        title: "Bölüm",
        slots: [
          {
            ...points,
            questionIds: [
              await add({ ...pages, minNumber: 1, maxNumber: 2 }),
              await add({ ...pages, minNumber: 3, maxNumber: 4 }),
            ],
          },
          { ...points, heading: "Tecvid" },
          { ...points, questionIds: [await add({ text: "Kısaca anlat" })] },
          { linkedPoints: [points, points], setIds: [setId] },
          { ...points, heading: "Mahreç" },
        ],
      },
    ],
  });
  await send(page, "POST", `/exams/${examId}/create`);
  const { id } = await send(page, "POST", "/attempts", { examId, studentId });
  await page.goto(`/attempts/${id}`);
}

const slotButton = (page: Page, number: number) =>
  page.getByRole("button", { name: new RegExp(`^${number}\\. soru`) });
const score = (page: Page, points: string) =>
  page.getByRole("radio", { name: points, exact: true }).click();

test("a score for a number replaced in another tab is dropped", async ({
  browser,
}) => {
  const page = await signIn(browser);
  await startFollowUps(page, "9-E");
  const asked = (tab: Page) => tab.getByText(/^\d\. sayfayı oku$/);
  await expect(asked(page)).toBeVisible();
  await slotButton(page, 2).click();
  await expect(page.getByText("Tecvid", { exact: true })).toBeVisible();
  await slotButton(page, 1).click();
  const before = (await asked(page).textContent())!;

  const stale = await page.context().newPage();
  await stale.goto(page.url());
  // It opens at the first question without a score.
  await expect(asked(stale)).toHaveText(before);
  await page.getByRole("button", { name: "Başka sayı çek" }).click();
  await expect(asked(page)).not.toHaveText(before);
  const after = (await asked(page).textContent())!;

  await score(stale, "2");
  const alert = stale.getByRole("alert");
  await expect(alert).toContainText("Eski soruya verdiğiniz puan veya not");
  await expect(asked(stale)).toHaveText(after);
  await expect(slotButton(stale, 1)).toHaveText("1. soru (puanlanmadı)");
  await expect(
    stale.getByRole("button", { name: "Tekrar kaydet" }),
  ).toHaveCount(0);
  // What's shown now takes scores again, and so does its fixed slot.
  await score(stale, "1");
  await expect(alert).toHaveCount(0);
  await slotButton(stale, 2).click();
  await expect(stale.getByText(`Soru: ${after}`)).toBeVisible();
  await score(stale, "2");
  await expect(stale.getByText("Kaydedildi")).toBeVisible();
  await stale.reload();
  await expect(slotButton(stale, 1)).toHaveText("1. soru (1/2)");
  await expect(slotButton(stale, 2)).toHaveText("2. soru (2/2)");
  await page.context().close();
});

test("a replacement shows while other changes are still unsaved", async ({
  browser,
}) => {
  const page = await signIn(browser);
  await startFollowUps(page, "9-F");
  const asked = page.getByText(/^\d\. sayfayı oku$/);
  await expect(asked).toBeVisible();
  const before = (await asked.textContent())!;
  await slotButton(page, 2).click();
  await expect(page.getByText(`Soru: ${before}`)).toBeVisible();
  await score(page, "2");

  await slotButton(page, 3).click();
  await expect(page.getByText("Kısaca anlat")).toBeVisible();
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await page.route("**/api/attempts/*/draws/*", (route) => route.abort());
  await score(page, "1");
  await page.getByLabel("Not").fill("Kalsın");
  await page.getByLabel("Not").blur();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("kaydedilemedi");
  await page.unroute("**/api/attempts/*/draws/*");

  await slotButton(page, 1).click();
  await page.getByRole("button", { name: "Başka soru çek" }).click();
  await page.getByRole("button", { name: "Evet, değiştir" }).click();
  await expect(slotButton(page, 2)).toHaveText("2. soru (puanlanmadı)");
  await expect(asked).not.toHaveText(before);
  const after = (await asked.textContent())!;
  await slotButton(page, 2).click();
  await expect(page.getByText(`Soru: ${after}`)).toBeVisible();
  await page.getByLabel("Not").fill("Yeni not");
  await score(page, "1");
  await expect(slotButton(page, 2)).toHaveText("2. soru (1/2)");

  // The other change is still there, and still waits to be saved.
  await expect(alert).toContainText("kaydedilemedi");
  await slotButton(page, 3).click();
  await expect(page.getByLabel("Not")).toHaveValue("Kalsın");
  await expect(slotButton(page, 3)).toHaveText("3. soru (1/2)");
  await page.getByRole("button", { name: "Tekrar kaydet" }).click();
  await expect(alert).toHaveCount(0);

  // A fixed slot of an untitled set names the number that was asked.
  await slotButton(page, 4).click();
  const sura = page.getByText(/^11[34]\. sureyi oku$/);
  await expect(sura).toBeVisible();
  const text = (await sura.textContent())!;
  await slotButton(page, 6).click();
  await expect(page.getByText("Mahreç", { exact: true })).toBeVisible();
  await expect(page.getByText(`Soru seti: ${text}`)).toBeVisible();

  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await page.reload();
  await expect(slotButton(page, 3)).toHaveText("3. soru (1/2)");
  await slotButton(page, 2).click();
  await expect(page.getByLabel("Not")).toHaveValue("Yeni not");
  await slotButton(page, 3).click();
  await expect(page.getByLabel("Not")).toHaveValue("Kalsın");
  await page.context().close();
});

test("a replaced question takes no input until the new one is loaded", async ({
  browser,
}) => {
  const page = await signIn(browser);
  await startFollowUps(page, "9-G");
  const asked = page.getByText(/^\d\. sayfayı oku$/);
  await expect(asked).toBeVisible();
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await page.route("**/api/attempts/*", (route) => route.abort());
  await page.getByRole("button", { name: "Başka soru çek" }).click();
  const load = page.getByRole("button", { name: "Soru çek", exact: true });
  // Loading is tried a few times first.
  await expect(load).toBeVisible({ timeout: 15_000 });
  await expect(asked).toHaveCount(0);
  await expect(page.getByLabel("Not")).toHaveCount(0);
  await page.unroute("**/api/attempts/*");
  await load.click();
  await expect(asked).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await score(page, "2");
  await expect(page.getByText("Kaydedildi")).toBeVisible();
  await page.reload();
  await expect(slotButton(page, 1)).toHaveText("1. soru (2/2)");
  await page.context().close();
});

test("an archived question can be taken out of a draft", async ({ browser }) => {
  const page = await signIn(browser);
  const ids: string[] = [];
  for (const text of ["Kalan soru", "Arşivlenen soru", "Başka arşivlenen soru"]) {
    const { id } = await send(page, "POST", "/questions", { placeId: null, text });
    ids.push(id);
  }
  const [kept, archived, unpicked] = ids;
  const { id: examId } = await send(page, "POST", "/exams", { title: "Taslak" });
  await send(page, "PUT", `/exams/${examId}`, {
    title: "Taslak",
    classIds: [],
    sections: [
      {
        title: "Bölüm",
        slots: [{ minPoints: 0, maxPoints: 1, questionIds: [kept, archived] }],
      },
    ],
  });
  for (const id of [archived, unpicked]) {
    await send(page, "PUT", `/questions/${id}/archived`, { archived: true });
  }

  await page.goto(`/exams/${examId}`);
  const summary = page.getByText("1 arşivlenmiş soru çekilmez");
  await expect(summary).toBeVisible();
  await expect(page.getByText("Kalan soru")).toBeVisible();
  await page.getByRole("button", { name: "Soru seç" }).click();
  // Only a picked one is listed, and once it's taken out it can't come back.
  await expect(page.getByRole("checkbox", { name: "Kalan soru" })).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Başka arşivlenen soru" }),
  ).toHaveCount(0);
  const row = page.getByRole("checkbox", { name: "Arşivlenen soru", exact: true });
  await expect(row).toBeChecked();
  await expect(page.getByText("arşivde, çekilmez")).toHaveCount(1);
  await row.click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Tamam" }).click();
  await expect(summary).toHaveCount(0);
  await page.getByRole("button", { name: "Taslağı kaydet" }).click();
  await expect(page.getByText("Taslak kaydedildi.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Kalan soru")).toBeVisible();
  await expect(summary).toHaveCount(0);
});
