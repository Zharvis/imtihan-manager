import { expect, test } from "@playwright/test";
import { serverEnv } from "./config.js";
import { guestPage } from "./helpers.js";

test("anyone can read the privacy policy and terms", async ({ browser }) => {
  const guest = await guestPage(browser);
  for (const [name, path] of [
    ["Gizlilik politikası", "/privacy"],
    ["Kullanım koşulları", "/terms"],
  ] as const) {
    await guest.goto("/login");
    await guest.getByRole("link", { name }).click();
    await expect(guest).toHaveURL(path);
    await expect(guest.getByRole("heading", { name, level: 1 })).toBeVisible();
    await expect(guest.getByText(serverEnv.OPERATOR_EMAIL)).toBeVisible();
    // Google opens the address directly.
    await guest.reload();
    await expect(guest.getByRole("heading", { name, level: 1 })).toBeVisible();
  }
  await guest.context().close();
});
