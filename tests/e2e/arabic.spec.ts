import { expect, test, type Locator } from "@playwright/test";

const styleOf = (locator: Locator) =>
  locator.evaluate((element) => {
    const { direction, lineHeight, fontSize } = getComputedStyle(element);
    return { direction, spacing: parseFloat(lineHeight) / parseFloat(fontSize) };
  });

test("Arabic content reads right to left on the Turkish page", async ({
  page,
}) => {
  const question = "ما هي أَرْكَانُ الإِسْلَامِ؟";
  const answer = "الشَّهَادَةُ وَالصَّلَاةُ وَالزَّكَاةُ وَالصَّوْمُ وَالْحَجُّ.";
  await page.goto("/questions/import");
  const list = page.getByLabel("Soru listesi");
  await list.fill(`العقيدة\tالفقه\tالأركان\t${question}\t${answer}`);
  expect(await styleOf(list)).toMatchObject({ direction: "rtl" });

  const cell = page.getByRole("cell", { name: question });
  const style = await styleOf(cell);
  expect(style.direction).toBe("rtl");
  expect(style.spacing).toBeCloseTo(1.9);
  expect((await styleOf(page.locator("body"))).direction).toBe("ltr");
  expect((await styleOf(page.getByRole("cell", { name: "1" }))).spacing).toBeCloseTo(1.5);
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(() =>
      [...document.fonts].some(
        ({ family, status }) => family.includes("Naskh") && status === "loaded",
      ),
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "1 soruyu ekle" }).click();
  await expect(page.getByText("1 soru eklendi.")).toBeVisible();

  // The path starts on the left, though all its names are Arabic.
  await page.goto("/questions");
  await expect(page.getByRole("link", { name: question })).toBeVisible();
  const path = page.getByText(/العقيدة.*›.*الفقه.*›.*الأركان/);
  const [field, topic] = await path.evaluate((element) => {
    const node = element.firstChild!;
    const text = node.textContent!;
    const leftOf = (name: string) => {
      const range = document.createRange();
      range.setStart(node, text.indexOf(name));
      range.setEnd(node, text.indexOf(name) + name.length);
      return range.getBoundingClientRect().left;
    };
    return [leftOf("العقيدة"), leftOf("الأركان")];
  });
  expect(field).toBeLessThan(topic!);

  await page.getByRole("link", { name: question }).click();
  const text = page.getByLabel("Soru metni");
  await expect(text).toHaveValue(question);
  expect((await styleOf(text)).direction).toBe("rtl");
});
