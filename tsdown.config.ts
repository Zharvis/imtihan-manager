import { defineConfig } from "tsdown";

export default defineConfig({
  entry: [
    "src/server/index.ts",
    "src/server/migrate.ts",
    "src/server/create-org.ts",
    "src/server/reset-password.ts",
  ],
  format: "esm",
  platform: "node",
  // Each browser test suite builds into a folder of its own.
  outDir: `${process.env.DIST_DIR ?? "dist"}/server`,
  fixedExtension: false,
  dts: false,
});
