import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test("the footer shows the version from package.json", async ({ page }) => {
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  await page.goto("/");
  await expect(page.getByRole("contentinfo")).toContainText(`Sürüm ${version}`);
});
