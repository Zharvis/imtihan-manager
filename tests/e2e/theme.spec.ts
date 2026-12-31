import { expect, test } from "@playwright/test";

test("starts light, and remembers the theme picked", async ({ page }) => {
  const scheme = (dark: boolean) =>
    expect
      .poll(() =>
        page.evaluate(() => {
          const canvas = document.createElement("canvas").getContext("2d")!;
          canvas.fillStyle = getComputedStyle(document.body).backgroundColor;
          canvas.fillRect(0, 0, 1, 1);
          return canvas.getImageData(0, 0, 1, 1).data[0]! < 128;
        }),
      )
      .toBe(dark);
  const pick = (name: string) =>
    page
      .getByRole("radiogroup", { name: "Tema" })
      .getByRole("radio", { name })
      .click();

  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/settings");
  await expect(page.getByRole("radio", { name: "Açık" })).toBeChecked();
  await scheme(false);

  await pick("Koyu");
  await page.emulateMedia({ colorScheme: "light" });
  await scheme(true);
  await page.reload();
  await expect(page.getByRole("radio", { name: "Koyu" })).toBeChecked();
  await scheme(true);
  await page.emulateMedia({ media: "print" });
  await scheme(false);
  await page.emulateMedia({ media: null });

  await pick("Sistem");
  await scheme(false);
  await page.emulateMedia({ colorScheme: "dark" });
  await scheme(true);
});
