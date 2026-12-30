import { expect, test } from "@playwright/test";

test("the header and the tab show the app's name", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("banner")).toContainText("Imtihan Manager");
  await expect(page).toHaveTitle("Imtihan Manager");
});
