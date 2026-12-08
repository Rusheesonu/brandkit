// Ship the repo's README and LICENSE inside the package, with relative links made
// absolute so images and links work on npmjs.com.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
const repo = "https://github.com/Rusheesonu/brandkit";
const md = readFileSync("../../README.md", "utf8")
  .replace(/\]\((?!https?:|#|mailto:)([^)\s]+\.(?:png|jpe?g|gif|svg))\)/g, `](https://raw.githubusercontent.com/Rusheesonu/brandkit/main/$1)`)
  .replace(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g, `](${repo}/blob/main/$1)`);
writeFileSync("README.md", md);
copyFileSync("../../LICENSE", "LICENSE");
