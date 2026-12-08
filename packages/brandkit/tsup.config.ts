import { defineConfig } from "tsup";

// Declarations come from `tsc -p tsconfig.build.json` (TypeScript 7 has no compiler API for dts bundlers).
export default defineConfig({
  entry: ["src/index.ts", "src/schema.ts", "src/cli.ts", "src/mcp/bin.ts"],
  format: ["esm"],
  dts: false,
  clean: true,
  target: "node20",
  sourcemap: true,
  external: ["@mendable/firecrawl-js"],
});
