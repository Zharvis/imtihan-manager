import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { editorOwner } from "./config.js";
import { send, signIn } from "./helpers.js";

// It would load pages where `hold` can't hold them back.
test.use({ serviceWorkers: "block" });

/** Holds back such requests, until `release` lets them through or fails them. */
async function hold(page: Page, path: string, method: string) {
  let count = 0;
  let release!: (outcome: "continue" | "abort") => void;
  const outcome = new Promise<"continue" | "abort">((resolve) => {
    release = resolve;
  });
  await page.route(path, async (route) => {
    if (route.request().method() !== method) return route.fallback();
    count++;
    return (await outcome) === "abort" ? route.abort() : route.continue();
  });
  return { release, count: () => count };
}

/** Opens a new exam draft, empty unless it gets a structure. */
async function openDraft(page: Page, structure?: object) {
  const title = `Taslak ${randomUUID()}`;
  const { id } = await send(page, "POST", "/exams", { title });
  if (structure) {
    await send(page, "PUT", `/exams/${id}`, { title, ...structure });
  }
  await page.goto(`/exams/${id}`);
  await expect(page.getByLabel("Sınav adı")).toHaveValue(title);
}

test("a question is saved as its editor showed it", async ({ browser }) => {
  const page = await signIn(browser, editorOwner.email);
  await page.goto("/questions/new");
  const text = page.getByLabel("Soru metni");
  await text.fill(`Soru ${randomUUID()}`);
  const saves = await hold(page, "**/api/questions", "POST");
  await page.getByRole("button", { name: "Soruyu kaydet" }).click();
  await expect.poll(saves.count).toBe(1);

  await text.focus();
  await page.keyboard.type("sonradan");
  const shown = await text.inputValue();
  saves.release("continue");
  await expect(page.getByRole("link", { name: shown })).toBeVisible();
  await page.context().close();
});

test("a new question set is saved only once", async ({ browser }) => {
  const page = await signIn(browser, editorOwner.email);
  await page.goto("/questions/sets/new");
  const first = page.getByLabel("1. soru metni");
  await first.fill(`Set ${randomUUID()}`);
  await page.getByLabel("2. soru metni").fill("İkincisi");
  const saves = await hold(page, "**/api/question-sets", "POST");
  const save = page.getByRole("button", { name: "Seti kaydet" });
  await save.click();
  await expect.poll(saves.count).toBe(1);

  await first.focus();
  await page.keyboard.type("sonradan");
  const shown = await first.inputValue();
  // Does nothing to a disabled button.
  await save.evaluate((button: HTMLButtonElement) => button.click());
  saves.release("continue");
  await expect(page.getByRole("link", { name: shown })).toHaveCount(1);
  expect(saves.count()).toBe(1);
  await page.context().close();
});

test("a saved question set stays locked until the next page is loaded", async ({
  browser,
}) => {
  const page = await signIn(browser, editorOwner.email);
  await page.goto("/questions/sets/new");
  const first = page.getByLabel("1. soru metni");
  const text = `Set ${randomUUID()}`;
  await first.fill(text);
  await page.getByLabel("2. soru metni").fill("İkincisi");
  const nextPage = await hold(page, "**/*.js", "GET");
  const saved = page.waitForResponse("**/api/question-sets");
  const save = page.getByRole("button", { name: "Seti kaydet" });
  await save.click();
  await saved;
  await expect.poll(nextPage.count).toBeGreaterThan(0);

  await expect(save).toBeDisabled();
  await first.focus();
  await page.keyboard.type("sonradan");
  await expect(first).toHaveValue(text);
  nextPage.release("continue");
  await expect(page.getByRole("link", { name: text })).toHaveCount(1);
  await page.context().close();
});

test("a question can be edited again after its save failed", async ({ browser }) => {
  const page = await signIn(browser, editorOwner.email);
  await page.goto("/questions/new");
  const text = page.getByLabel("Soru metni");
  await text.fill("Kaydedilemeyen");
  const saves = await hold(page, "**/api/questions", "POST");
  await page.getByRole("button", { name: "Soruyu kaydet" }).click();
  await expect.poll(saves.count).toBe(1);
  saves.release("abort");
  await expect(page.getByRole("alert")).toContainText("Sunucuya ulaşılamadı");
  await text.press("End");
  await page.keyboard.type(" soru");
  await expect(text).toHaveValue("Kaydedilemeyen soru");
  await page.context().close();
});

test("a draft's failed save is shown after another edit", async ({ browser }) => {
  const page = await signIn(browser, editorOwner.email);
  await openDraft(page);
  const saves = await hold(page, "**/api/exams/*", "PUT");
  await page.getByRole("button", { name: "Bölüm ekle" }).click();
  const save = page.getByRole("button", { name: "Taslağı kaydet" });
  await save.click();
  await expect.poll(saves.count).toBe(1);

  await page.getByRole("button", { name: "Bölüm ekle" }).click();
  await expect(page.getByLabel("2. bölüm adı")).toBeVisible();
  await expect(save).toBeDisabled();
  saves.release("abort");
  await expect(page.getByRole("alert")).toContainText("Sunucuya ulaşılamadı");
  await expect(save).toBeEnabled();
  await page.context().close();
});

test("leaving a draft asks while it's being saved", async ({ browser }) => {
  const page = await signIn(browser, editorOwner.email);
  await openDraft(page);
  const saves = await hold(page, "**/api/exams/*", "PUT");
  await page.getByRole("button", { name: "Bölüm ekle" }).click();
  await page.getByRole("button", { name: "Taslağı kaydet" }).click();
  await expect.poll(saves.count).toBe(1);

  const questions: string[] = [];
  page.on("dialog", (dialog) => {
    questions.push(dialog.message());
    void dialog.dismiss();
  });
  const link = page.getByRole("link", { name: "Sorular" }).first();
  await link.click();
  await expect
    .poll(() => questions)
    .toEqual(["Kaydedilmemiş değişiklikler silinsin mi?"]);
  await expect(page.getByRole("heading", { name: "Sınav taslağı" })).toBeVisible();

  // Once it's saved, there's nothing to ask about.
  saves.release("continue");
  await expect(page.getByText("Taslak kaydedildi.")).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/questions/);
  expect(questions).toHaveLength(1);
  await page.context().close();
});

test("a draft is locked while it's being created", async ({ browser }) => {
  const page = await signIn(browser, editorOwner.email);
  const { id: classId } = await send(page, "POST", "/classes", {
    name: `Sınıf ${randomUUID()}`,
  });
  const slots = [{ minPoints: 0, maxPoints: 5, heading: "Tecvid" }];
  await openDraft(page, {
    classIds: [classId],
    sections: [{ title: "Bölüm", slots }],
  });
  const creation = await hold(page, "**/api/exams/*/create", "POST");
  await page.getByRole("button", { name: "Sınavı oluştur" }).click();
  await page.getByRole("button", { name: "Evet, oluştur" }).click();
  await expect.poll(creation.count).toBe(1);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  const title = page.getByLabel("Sınav adı");
  const shown = await title.inputValue();
  await title.focus();
  await page.keyboard.type("sonradan");
  await expect(title).toHaveValue(shown);

  creation.release("abort");
  await expect(page.getByRole("alert")).toContainText("Sunucuya ulaşılamadı");
  await title.press("End");
  await page.keyboard.type(" sonradan");
  await expect(title).toHaveValue(`${shown} sonradan`);
  await page.context().close();
});
