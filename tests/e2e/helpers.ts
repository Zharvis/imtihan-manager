import { randomInt } from "node:crypto";
import { expect, type Browser, type Page } from "@playwright/test";
import { password } from "./config.js";

/**
 * A page with no session. Close its context when done. Each gets its own
 * address, because sign-ups are rate limited to a few per address.
 */
export async function guestPage(browser: Browser) {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    extraHTTPHeaders: { "x-forwarded-for": `10.0.0.${randomInt(1, 255)}` },
  });
  return context.newPage();
}

export async function choose(page: Page, field: string, option: string) {
  await page.getByRole("combobox", { name: field }).click();
  await page.getByRole("option", { name: option }).click();
  // The list fades out, and the next field may have the same options.
  await expect(page.getByRole("listbox")).toHaveCount(0);
}

export async function createInvitation(page: Page, email: string, role: string) {
  await page.goto("/members");
  await page.getByLabel("Davet edilecek e-posta").fill(email);
  await choose(page, "Rol", role);
  await page.getByRole("button", { name: "Davet oluştur" }).click();
  return page.getByLabel(`Davet bağlantısı: ${email}`).inputValue();
}

export async function signUp(page: Page, link: string, email: string) {
  await page.goto(link);
  await page.getByLabel("Ad soyad").fill("Yeni Kişi");
  await page.getByLabel("E-posta").fill(email);
  await page.getByRole("textbox", { name: "Parola" }).fill(password);
  await page.getByRole("button", { name: "Hesap oluştur" }).click();
}

/** Finishes the open attempt, which leads to the main page, and opens its result. */
export async function finishAndOpenResult(page: Page) {
  const attemptId = new URL(page.url()).pathname.split("/").at(-1);
  await page.getByRole("button", { name: "Sınavı bitir" }).click();
  await page.getByRole("button", { name: "Evet, bitir" }).click();
  await expect(page).toHaveURL("/");
  await page.goto(`/results/${attemptId}`);
}
