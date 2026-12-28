import { execFileSync } from "node:child_process";
import { expect, test as setup } from "@playwright/test";
import { outsider, owner, password, serverEnv } from "./config.js";

function createOrg(name: string, email: string) {
  execFileSync("node", ["dist/server/create-org.js"], {
    env: {
      ...process.env,
      ...serverEnv,
      ORG_NAME: name,
      ORG_SLUG: name.toLowerCase(),
      OWNER_EMAIL: email,
      OWNER_PASSWORD: password,
    },
    stdio: "inherit",
  });
}

setup("create organizations and sign in", async ({ page }) => {
  for (const org of owner.orgs) createOrg(org, owner.email);
  createOrg(outsider.org, outsider.email);

  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Email").fill(owner.email);
  await page.getByRole("textbox", { name: "Password" }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Acme items" })).toBeVisible();
  await page.context().storageState({ path: "playwright/.auth/user.json" });
});
