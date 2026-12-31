import { expect, test, type Page } from "@playwright/test";
import { runOwner } from "./config.js";
import { choose, send, signIn } from "./helpers.js";

// These tests build on each other: they share one organization, and each uses the
// classes, exams and results of those before it. Run the whole file, not one test.

async function addExam(page: Page, title: string, classIds: string[]) {
  const { id } = await send(page, "POST", "/exams", { title });
  await send(page, "PUT", `/exams/${id}`, {
    title,
    classIds,
    sections: [
      {
        title: "Bölüm",
        slots: [{ minPoints: 0, maxPoints: 2, heading: "Tecvid" }],
      },
    ],
  });
  await send(page, "POST", `/exams/${id}/create`);
}

test("the class is called one by one, and the exam stays picked", async ({
  browser,
}) => {
  const page = await signIn(browser, runOwner.email);
  await expect(
    page.getByText("Kullanıma açılmış bir sınav yok."),
  ).toBeVisible();

  const { id: classId } = await send(page, "POST", "/classes", { name: "A" });
  for (const firstName of ["Ali", "Banu", "Cem"]) {
    await send(page, "POST", "/students", { firstName, lastName: "Ak", classId });
  }
  await addExam(page, "Kış sınavı", [classId]);
  await addExam(page, "Yaz sınavı", [classId]);
  await page.reload();

  // With two exams, it doesn't guess.
  await expect(page.getByRole("button", { name: "Sınavı başlat" })).toHaveCount(0);
  await page.getByRole("button", { name: "Seç Kış sınavı" }).click();
  const next = page.locator("[aria-live]").filter({ hasText: "Sıradaki öğrenci" });
  await expect(next).toContainText("Ali Ak");
  await page.getByRole("button", { name: "Sonrakine geç" }).click();
  await expect(next).toContainText("Banu Ak");
  await expect(
    page.getByRole("list", { name: "Bekleyenler" }).getByRole("listitem"),
  ).toHaveText([/Cem Ak/, /Ali Ak.*Ertelendi/]);

  // A search also finds the student who is next.
  await page.getByLabel("Öğrenci ara").fill("banu");
  await expect(page.getByRole("button", { name: "Başlat Banu Ak" })).toBeVisible();
  await page.getByLabel("Öğrenci ara").fill("yok");
  await expect(page.getByText("Öğrenci bulunamadı.")).toBeVisible();

  await page.getByRole("button", { name: "Sınavı başlat" }).click();
  await expect(page.getByRole("heading", { name: "Banu Ak" })).toBeVisible();
  await page.getByRole("radio", { name: "2", exact: true }).click();
  await expect(page.getByText("Toplam: 2 / 2")).toBeVisible();
  await page.getByRole("button", { name: "Sınavı bitir" }).click();
  await page.getByRole("button", { name: "Evet, bitir" }).click();

  // It leads back to the page, where the exam and who was skipped are remembered.
  await expect(page).toHaveURL("/");
  await expect(next).toContainText("Cem Ak");
  await expect(next).toContainText("Tamamlanan: 1 / 3");
  await expect(
    page.getByRole("progressbar", { name: "Kış sınavı" }),
  ).toHaveAttribute("aria-valuenow", "1");

  // An attempt of another exam stays within reach.
  await page.getByRole("button", { name: "Sınavı başlat" }).click();
  await expect(page.getByRole("heading", { name: "Cem Ak" })).toBeVisible();
  await page.getByRole("link", { name: "Sınav yap" }).click();
  await choose(page, "Sınavı değiştir", "Yaz sınavı");
  await expect(next).toContainText("Ali Ak");
  await page
    .getByRole("list", { name: "Yarım kalan diğer sınavlarınız" })
    .getByRole("link", { name: "Devam et Cem Ak" })
    .click();
  await expect(page.getByRole("heading", { name: "Cem Ak" })).toBeVisible();
  await page.context().close();
});

const nextStudent = (page: Page) =>
  page.locator("[aria-live]").filter({ hasText: "Sıradaki öğrenci" });

/** What the browser does when its window is used again. */
const refocus = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));

async function scoreAndFinish(page: Page) {
  await page.getByRole("radio", { name: "2", exact: true }).click();
  await expect(page.getByText("Toplam: 2 / 2")).toBeVisible();
  await page.getByRole("button", { name: "Sınavı bitir" }).click();
  await page.getByRole("button", { name: "Evet, bitir" }).click();
  await expect(page).toHaveURL("/");
}

test("one class of an exam is tested, and each exam keeps its place", async ({
  browser,
}) => {
  const page = await signIn(browser, runOwner.email);
  const classIds: string[] = [];
  for (const [name, firstNames] of [
    ["7-A", ["Ada"]],
    ["7-B", ["Baha", "Buse", "Büşra"]],
  ] as const) {
    const { id: classId } = await send(page, "POST", "/classes", { name });
    classIds.push(classId);
    for (const firstName of firstNames) {
      await send(page, "POST", "/students", { firstName, lastName: "Su", classId });
    }
  }
  await addExam(page, "İki sınıf", classIds);
  await page.reload();
  await page.getByRole("button", { name: "Seç İki sınıf" }).click();
  const next = nextStudent(page);
  await expect(next).toContainText("Ada Su");
  await expect(next).toContainText("Tamamlanan: 0 / 4");

  await choose(page, "Sınıf", "7-B");
  await expect(next).toContainText("Baha Su");
  await expect(next).toContainText("Tamamlanan: 0 / 3");
  await page.getByRole("button", { name: "Sınavı başlat" }).click();
  await expect(page.getByRole("heading", { name: "Baha Su" })).toBeVisible();
  await scoreAndFinish(page);
  await expect(next).toContainText("Buse Su");
  await expect(next).toContainText("Tamamlanan: 1 / 3");

  // Another exam doesn't disturb the class or who was skipped.
  await page.getByRole("button", { name: "Sonrakine geç" }).click();
  await expect(next).toContainText("Büşra Su");
  await choose(page, "Sınavı değiştir", "Yaz sınavı");
  await expect(next).toContainText("Ali Ak");
  await expect(page.getByRole("combobox", { name: "Sınıf" })).toHaveCount(0);
  await choose(page, "Sınavı değiştir", "İki sınıf");
  await expect(next).toContainText("Büşra Su");
  await expect(page.getByRole("combobox", { name: "Sınıf" })).toHaveText("7-B");

  // An attempt in the other class stays within reach.
  await choose(page, "Sınıf", "7-A");
  await page.getByRole("button", { name: "Sınavı başlat" }).click();
  await expect(page.getByRole("heading", { name: "Ada Su" })).toBeVisible();
  await page.getByRole("link", { name: "Sınav yap" }).click();
  await choose(page, "Sınıf", "7-B");
  await expect(
    page
      .getByRole("list", { name: "Yarım kalan diğer sınavlarınız" })
      .getByRole("link", { name: "Devam et Ada Su" }),
  ).toBeVisible();

  // Finishing a resumed attempt goes on with its exam.
  await choose(page, "Sınavı değiştir", "Yaz sınavı");
  await page.getByRole("link", { name: "Devam et Ada Su" }).click();
  await expect(page.getByRole("heading", { name: "Ada Su" })).toBeVisible();
  await scoreAndFinish(page);
  await expect(page.getByRole("heading", { name: "İki sınıf" })).toBeVisible();
  await expect(next).toContainText("Büşra Su");
  await page.context().close();
});

test("the page keeps up with slow, failed and outdated answers", async ({
  browser,
}) => {
  const page = await signIn(browser, runOwner.email);
  await page.getByRole("button", { name: "Seç Yaz sınavı" }).click();
  const next = nextStudent(page);
  await expect(next).toContainText("Ali Ak");

  // The lists refresh before the exam opens. The name must not move on.
  await page.route("**/api/exams/progress", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.continue();
  });
  await page.getByRole("button", { name: "Sınavı başlat" }).click();
  await expect(page.getByRole("tab", { name: "Devam edenler 1" })).toBeVisible();
  await expect(next).toContainText("Ali Ak", { timeout: 1 });
  await expect(page.getByRole("heading", { name: "Ali Ak" })).toBeVisible();
  await page.unroute("**/api/exams/progress");
  const attemptId = new URL(page.url()).pathname.split("/").at(-1);
  await scoreAndFinish(page);
  await expect(next).toContainText("Banu Ak");

  // Reopened elsewhere, it opens the exam, not the result it had.
  await expect(page.getByRole("tab", { name: "Tamamlananlar 1" })).toBeVisible();
  await send(page, "POST", `/attempts/${attemptId}/reopen`);
  await refocus(page);
  await page.getByRole("tab", { name: "Devam edenler 1" }).click();
  await page.getByRole("link", { name: "Devam et Ali Ak" }).click();
  await expect(page.getByRole("button", { name: "Sınavı bitir" })).toBeVisible();
  await page.getByRole("link", { name: "Sınav yap" }).click();
  await expect(next).toContainText("Banu Ak");

  // Offline, what was loaded stays.
  await page.route("**/api/{exams,attempts}**", (route) => route.abort());
  await page.route("**/api/exams/**", (route) => route.abort());
  // A refresh still running from before would swallow a single refocus.
  await expect(async () => {
    await refocus(page);
    await expect(page.getByRole("alert").first()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 25_000 });
  await expect(next).toContainText("Banu Ak");
  await expect(page.getByRole("button", { name: "Sınavı başlat" })).toBeEnabled();
  await page.context().close();
});

test("nothing is cut off on a small phone, and signing out works", async ({
  browser,
}) => {
  const page = await signIn(browser, runOwner.email);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sınav yap" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  // Two buttons in a row leave room for the name.
  await page.getByRole("button", { name: "Seç Kış sınavı" }).click();
  await page.getByRole("tab", { name: /Tamamlananlar/ }).click();
  const name = await page
    .getByRole("list", { name: "Tamamlananlar" })
    .getByText("Banu Ak", { exact: true })
    .first()
    .boundingBox();
  expect(name!.height).toBeLessThan(30);
  // The menu scrolls to the page that is open.
  await page.goto("/members");
  await expect(
    page.getByRole("link", { name: "Üyeler", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  const account = page.getByRole("button", { name: "Hesap" });
  await account.click();
  await expect(page.getByRole("menu").getByText(runOwner.email)).toBeVisible();
  await page.getByRole("menuitem", { name: "Ayarlar" }).click();
  await expect(page).toHaveURL("/settings");
  await expect(page.getByRole("heading", { name: "Ayarlar" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await account.click();
  await page.getByRole("menuitem", { name: "Çıkış yap" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.context().close();
});
