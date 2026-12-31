import tailwindcss from "@tailwindcss/vite";
import { expect, test } from "@playwright/test";
import react from "@vitejs/plugin-react";
import { build, preview, type InlineConfig, type PreviewServer } from "vite";
import { distDir } from "./config.js";

// The app has no page with every control, so this builds and serves one of its own.
const PAGE = "tests/e2e/disabled-controls/index.html";
let server: PreviewServer;

test.beforeAll(async () => {
  const config: InlineConfig = {
    configFile: false,
    logLevel: "error",
    publicDir: false,
    plugins: [react(), tailwindcss()],
    build: {
      outDir: `${distDir}/controls`,
      emptyOutDir: true,
      rollupOptions: { input: PAGE },
    },
    // Takes the next free one if it's in use.
    preview: { port: 5300 },
  };
  await build(config);
  server = await preview(config);
});

test.afterAll(() => server?.close());

test("every disabled control looks disabled", async ({ page }) => {
  await page.goto(server.resolvedUrls!.local[0] + PAGE);
  const main = page.getByRole("main");
  await expect(main, "add new wrappers to disabled-controls/main.tsx").toHaveAttribute(
    "data-unlisted",
    "",
  );
  await expect(page.getByRole("menuitem")).toBeVisible();

  const read = () =>
    page.evaluate(() => {
      const parts = document.querySelectorAll(
        ":is(button, input, textarea, label, [role=menuitem], [data-slot=slider-track], [data-slot=slider-thumb]):is([data-disabled], :disabled, :has(:disabled)), section:has(:disabled) svg",
      );
      const opacities: Record<string, number[]> = {};
      for (const part of parts) {
        // The hidden inputs that only carry a value in a form.
        if (part.matches("[type=hidden], [data-slot$=-input][tabindex='-1']")) continue;
        if (getComputedStyle(part).opacity === "0") continue;
        let opacity = 1;
        for (let node: Element | null = part; node; node = node.parentElement) {
          opacity *= Number(getComputedStyle(node).opacity);
        }
        // An open menu is outside its section.
        const name = part.closest("section")?.ariaLabel ?? "menu item";
        const seen = (opacities[name] ??= []);
        if (!seen.includes(opacity)) seen.push(opacity);
      }
      return opacities;
    });
  const names = await main
    .locator("section")
    .evaluateAll((sections) => sections.map((section) => section.ariaLabel!));
  expect(names.length).toBeGreaterThan(0);
  // Every part of each: neither left at full strength nor dimmed twice.
  await expect
    .poll(read)
    .toEqual(Object.fromEntries(names.map((name) => [name, [0.5]])));
});
