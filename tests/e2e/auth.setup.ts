import { execFileSync } from "node:child_process";
import { expect, test as setup } from "@playwright/test";
import {
  agentOwner,
  distDir,
  editorOwner,
  outsider,
  runOwner,
  owner,
  password,
  screenOwner,
  serverEnv,
  setsOwner,
  storageState,
} from "./config.js";

function createOrg(name: string, email: string) {
  execFileSync("node", [`${distDir}/server/create-org.js`], {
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
  createOrg(agentOwner.org, agentOwner.email);
  createOrg(setsOwner.org, setsOwner.email);
  createOrg(screenOwner.org, screenOwner.email);
  createOrg(runOwner.org, runOwner.email);
  createOrg(editorOwner.org, editorOwner.email);

  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("E-posta").fill(owner.email);
  await page.getByRole("textbox", { name: "Parola" }).fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page.getByRole("heading", { name: "Sınav yap" })).toBeVisible();
  await page.context().storageState({ path: storageState });
});
