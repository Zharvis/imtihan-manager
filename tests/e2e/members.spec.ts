import { expect, test } from "@playwright/test";
import { outsider, owner, password } from "./config.js";
import { createInvitation, guestPage, signUp } from "./helpers.js";

test("an invited examiner joins, and an invited admin can manage", async ({
  page,
  browser,
}) => {
  for (const [role, email] of [
    ["Sınav görevlisi", "new.examiner@example.com"],
    ["Yönetici", "new.admin@example.com"],
  ] as const) {
    const link = await createInvitation(page, email, role);
    const guest = await guestPage(browser);
    await signUp(guest, link, email);
    await expect(
      guest.getByRole("heading", { name: "Sınav yap" }),
    ).toBeVisible();

    await guest.getByRole("link", { name: "Üyeler" }).click();
    const row = guest
      .getByRole("list", { name: "Üyeler" })
      .getByRole("listitem")
      .filter({ hasText: email });
    await expect(row).toContainText(role);

    const isAdmin = role === "Yönetici";
    await expect(guest.getByLabel("Davet edilecek e-posta")).toBeVisible({
      visible: isAdmin,
    });
    await expect(guest.getByRole("link", { name: "Sorular" })).toBeVisible({
      visible: isAdmin,
    });
    await guest.goto("/questions");
    await expect(
      isAdmin
        ? guest.getByRole("heading", { name: "Sorular" })
        : guest.getByText("Bu sayfa yalnızca yöneticilere açık."),
    ).toBeVisible();
    await guest.context().close();
  }
});

test("an admin changes a member's role, then removes them", async ({
  page,
  browser,
}) => {
  const email = "leaver@example.com";
  const link = await createInvitation(page, email, "Sınav görevlisi");
  const guest = await guestPage(browser);
  await signUp(guest, link, email);
  await expect(guest.getByRole("heading", { name: "Sınav yap" })).toBeVisible();

  await page.reload();
  const members = page
    .getByRole("list", { name: "Üyeler" })
    .getByRole("listitem");
  // Nobody can change the owner here.
  await expect(
    members.filter({ hasText: owner.email }).getByRole("button"),
  ).toHaveCount(0);
  const row = members.filter({ hasText: email });
  await expect(row).toContainText("Sınav görevlisi");
  await row.getByRole("button", { name: "Yönetici yap" }).click();
  await page.getByRole("button", { name: "Evet, değiştir" }).click();
  await expect(row.getByRole("button", { name: "Görevli yap" })).toBeVisible();
  await guest.goto("/questions");
  await expect(guest.getByRole("heading", { name: "Sorular" })).toBeVisible();

  await row.getByRole("button", { name: "Çıkar" }).click();
  await page.getByRole("button", { name: "Evet, çıkar" }).click();
  await expect(row).toHaveCount(0);
  await guest.goto("/");
  await expect(guest.getByText("Henüz bir kuruma üye değilsiniz.")).toBeVisible();
  // Their own settings don't depend on an organization.
  await guest.getByRole("button", { name: "Hesap" }).click();
  await guest.getByRole("menuitem", { name: "Ayarlar" }).click();
  await expect(guest.getByRole("radiogroup", { name: "Tema" })).toBeVisible();
  await guest.context().close();
});

test("a member who forgot their password gets back in with a link", async ({
  page,
  browser,
}) => {
  const email = "forgetful@example.com";
  const invitation = await createInvitation(page, email, "Sınav görevlisi");
  const guest = await guestPage(browser);
  await signUp(guest, invitation, email);
  await expect(guest.getByRole("heading", { name: "Sınav yap" })).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: `Parola sıfırla ${email}` }).click();
  await page.getByRole("button", { name: "Evet, bağlantı oluştur" }).click();
  const link = await page
    .getByLabel(`Parola sıfırlama bağlantısı: ${email}`)
    .inputValue();

  const newPassword = "forgetful-no-more";
  const setPassword = async () => {
    await guest.goto(link);
    await guest.getByRole("textbox", { name: "Parola" }).fill(newPassword);
    await guest.getByRole("button", { name: "Parolayı kaydet" }).click();
  };
  await setPassword();
  await expect(
    guest.getByRole("heading", { name: "Parolanız değişti" }),
  ).toBeVisible();
  await guest.getByRole("link", { name: "Giriş yap" }).click();
  await guest.getByLabel("E-posta").fill(email);
  await guest.getByRole("textbox", { name: "Parola" }).fill(newPassword);
  await guest.getByRole("button", { name: "Giriş yap" }).click();
  await expect(guest.getByRole("heading", { name: "Sınav yap" })).toBeVisible();

  await setPassword();
  await expect(guest.getByRole("alert")).toContainText("Bağlantı geçersiz");
  await guest.context().close();
});

test("a revoked invitation link stops working", async ({ page, browser }) => {
  const email = "revoked@example.com";
  const link = await createInvitation(page, email, "Sınav görevlisi");
  await page
    .getByRole("button", { name: `Geri al ${email} daveti` })
    .click();
  await expect(page.getByLabel(`Davet bağlantısı: ${email}`)).toHaveCount(0);

  const guest = await guestPage(browser);
  await signUp(guest, link, email);
  await expect(guest.getByRole("alert")).toHaveText(
    "Bu e-posta adresi için geçerli bir davet gerekiyor.",
  );
  await guest.goto("/");
  await expect(guest).toHaveURL(/\/login/);
  await guest.context().close();
});

test("data stays in its organization", async ({ browser }) => {
  const signIn = async (email: string) => {
    const page = await guestPage(browser);
    await page.goto("/classes");
    await page.getByLabel("E-posta").fill(email);
    await page.getByRole("textbox", { name: "Parola" }).fill(password);
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await expect(page).toHaveURL(/\/classes$/);
    return page;
  };
  // Its own session: switching would change the organization under other tests.
  const page = await signIn(owner.email);
  const switchOrg = async (name: string) => {
    await page.getByRole("combobox", { name: "Kurum" }).click();
    await page.getByRole("option", { name }).click();
    await expect(page.getByRole("combobox", { name: "Kurum" })).toHaveText(
      name,
    );
  };
  await page.getByRole("button", { name: "Sınıf ekle" }).click();
  await page.getByLabel("Sınıf adı").fill("Acme sınıfı");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByRole("link", { name: "Acme sınıfı" })).toBeVisible();

  await switchOrg("Globex");
  await page.getByRole("link", { name: "Sınıflar" }).click();
  await expect(page.getByText("Henüz sınıf yok.")).toBeVisible();
  await switchOrg("Acme");

  await page.context().close();

  const guest = await signIn(outsider.email);
  await expect(guest.getByText("Henüz sınıf yok.")).toBeVisible();
  await guest.context().close();
});
