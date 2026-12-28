import { expect, test, type Page } from "@playwright/test";
import { outsider, password } from "./config.js";

test.describe.configure({ mode: "serial" });

const items = (page: Page) =>
  page.getByRole("list", { name: "Items" }).getByRole("listitem");
const item = (page: Page, title: string) =>
  items(page).filter({ hasText: title });

async function switchOrg(page: Page, name: string) {
  await page.getByRole("combobox", { name: "Organization" }).click();
  await page.getByRole("option", { name }).click();
  await expect(
    page.getByRole("heading", { name: `${name} items` }),
  ).toBeVisible();
}

test("items persist and stay in their organization", async ({ page }) => {
  await page.goto("/");
  await switchOrg(page, "Acme");
  await page.getByLabel("New item").fill("Acme roadmap");
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(item(page, "Acme roadmap")).toBeVisible();
  await expect(page.getByLabel("New item")).toHaveValue("");

  await page.reload();
  await expect(item(page, "Acme roadmap")).toBeVisible();

  await switchOrg(page, "Globex");
  await expect(page.getByText("No items yet.")).toBeVisible();
  await expect(item(page, "Acme roadmap")).toHaveCount(0);

  await switchOrg(page, "Acme");
  await expect(item(page, "Acme roadmap")).toBeVisible();
});

test("changes status, filters and deletes", async ({ page }) => {
  await page.goto("/");
  await switchOrg(page, "Acme");
  await page.getByLabel("New item").fill("Temporary");
  await page.keyboard.press("Enter");

  await page.getByRole("combobox", { name: "Status of Temporary" }).click();
  await page.getByRole("option", { name: "Done" }).click();
  await page.getByRole("radio", { name: "Done" }).click();
  await expect(page).toHaveURL(/status=done/);
  await expect(items(page)).toHaveCount(1);
  await expect(item(page, "Temporary")).toBeVisible();

  const remove = page.getByRole("button", { name: "Delete Temporary" });
  await remove.click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(remove).toBeFocused();
  await remove.click();
  await page.getByRole("button", { name: "Delete forever" }).click();
  await expect(page.getByText("No items with this status.")).toBeVisible();
});

test("an invited person joins through their link", async ({ page, browser }) => {
  await page.goto("/members");
  const email = "new.hire@example.com";
  await page.getByLabel("Email to invite").fill(email);
  await page.getByRole("button", { name: "Create invitation" }).click();
  const link = await page
    .getByLabel(`Invitation link for ${email}`)
    .inputValue();

  const guest = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const guestPage = await guest.newPage();
  await guestPage.goto(link);
  await guestPage.getByLabel("Name").fill("New Hire");
  await guestPage.getByLabel("Email").fill(email);
  await guestPage.getByRole("textbox", { name: "Password" }).fill(password);
  await guestPage.getByRole("button", { name: "Create account" }).click();
  await expect(guestPage.getByRole("heading", { name: /items$/ })).toBeVisible();

  await guestPage.getByRole("link", { name: "Members" }).click();
  await expect(
    guestPage.getByRole("list", { name: "Members" }).getByText(email),
  ).toBeVisible();
  await expect(guestPage.getByLabel("Email to invite")).toBeHidden();
  await guest.close();
});

test("a revoked invitation link stops working", async ({ page, browser }) => {
  await page.goto("/members");
  const email = "revoked@example.com";
  await page.getByLabel("Email to invite").fill(email);
  await page.getByRole("button", { name: "Create invitation" }).click();
  const linkField = page.getByLabel(`Invitation link for ${email}`);
  const link = await linkField.inputValue();
  await page
    .getByRole("button", { name: `Revoke invitation for ${email}` })
    .click();
  await expect(linkField).toHaveCount(0);

  const guest = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const guestPage = await guest.newPage();
  await guestPage.goto(link);
  await guestPage.getByLabel("Name").fill("Revoked Guest");
  await guestPage.getByLabel("Email").fill(email);
  await guestPage.getByRole("textbox", { name: "Password" }).fill(password);
  await guestPage.getByRole("button", { name: "Create account" }).click();
  await expect(guestPage.getByRole("alert")).toHaveText(
    "You need a valid invitation for this email address",
  );

  await guestPage.goto("/");
  await expect(guestPage).toHaveURL(/\/login/);
  await guest.close();
});

test("another tenant's user sees none of it", async ({ browser }) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto("/?status=todo");
  await page.getByLabel("Email").fill(outsider.email);
  await page.getByRole("textbox", { name: "Password" }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: `${outsider.org} items` }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/\?status=todo$/);
  await expect(page.getByText("No items with this status.")).toBeVisible();
  await expect(item(page, "Acme roadmap")).toHaveCount(0);
  await context.close();
});
