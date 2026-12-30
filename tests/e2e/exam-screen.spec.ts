import { expect, test, type Page } from "@playwright/test";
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
    slots.push({ maxPoints, questionIds: [id] });
  }
  const { id: setId } = await send(page, "POST", "/question-sets", {
    placeId,
    title: "Set",
    questions: [{ text: "Setin ilki" }, { text: "Setin ikincisi" }],
  });
  slots.push({ linkedPoints: [1, 1], setIds: [setId] });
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

test("opening a question draws it, and many points get a slider", async ({
  browser,
}) => {
  const page = await guestPage(browser);
  await page.goto("/login");
  await page.getByLabel("E-posta").fill(screenOwner.email);
  await page.getByRole("textbox", { name: "Parola" }).fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page.getByRole("heading", { name: "Sınav yap" })).toBeVisible();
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
