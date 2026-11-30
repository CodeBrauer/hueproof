import { defineConfig } from "tsdown";

export default defineConfig({
  entry: "src/index.ts",
  platform: "node",
  deps: {
    // The color-name-list package is 19 MB; bundling it keeps only the list the server reads (about 200 kB).
    // Everything else stays a regular dependency.
    onlyBundle: ["color-name-list"],
  },
});
