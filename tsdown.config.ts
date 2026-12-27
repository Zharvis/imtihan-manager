import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/server/index.ts", "src/server/migrate.ts"],
  format: "esm",
  platform: "node",
  outDir: "dist/server",
  fixedExtension: false,
  dts: false,
});
