import { expect, test, type Page } from "@playwright/test";
import { password, runOwner } from "./config.js";
import { choose, guestPage } from "./helpers.js";

const send = async (page: Page, method: string, path: string, data?: unknown) => {
  const response = await page.request.fetch(`/api${path}`, { method, data });
  expect(response.ok(), `${method} ${path}`).toBe(true);
  return response.json();
};

async function addExam(page: Page, title: string, classId: string) {
  const { id } = await send(page, "POST", "/exams", { title });
  await send(page, "PUT", `/exams/${id}`, {
    title,
    classIds: [classId],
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
  const page = await guestPage(browser);
  await page.goto("/login");
  await page.getByLabel("E-posta").fill(runOwner.email);
  await page.getByRole("textbox", { name: "Parola" }).fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(
    page.getByText("Kullanıma açılmış bir sınav yok."),
  ).toBeVisible();

  const { id: classId } = await send(page, "POST", "/classes", { name: "A" });
  for (const firstName of ["Ali", "Banu", "Cem"]) {
    await send(page, "POST", "/students", { firstName, lastName: "Ak", classId });
  }
  await addExam(page, "Kış sınavı", classId);
  await addExam(page, "Yaz sınavı", classId);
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
  await expect(page.getByText("Bitti")).toBeVisible();

  // Back on the page, the exam and who was skipped are remembered.
  await page.getByRole("link", { name: "Sınav yap" }).click();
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

test("nothing is cut off on a small phone, and signing out works", async ({
  browser,
}) => {
  const page = await guestPage(browser);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/login");
  await page.getByLabel("E-posta").fill(runOwner.email);
  await page.getByRole("textbox", { name: "Parola" }).fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page.getByRole("heading", { name: "Sınav yap" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  // The menu scrolls to the page that is open.
  await page.goto("/members");
  await expect(
    page.getByRole("link", { name: "Üyeler", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Hesap" }).click();
  await expect(page.getByRole("menu").getByText(runOwner.email)).toBeVisible();
  await page.getByRole("menuitem", { name: "Çıkış yap" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.context().close();
});
