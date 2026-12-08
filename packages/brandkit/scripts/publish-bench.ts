/**
 * Copy a bench run into the web app: npm run bench:publish [-- --from bench/outputs]
 * Writes apps/web/data/bench.json (results without the bulky parts) and the page
 * screenshots plus reference shots under apps/web/public/bench/.
 */
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { BenchResults } from "../bench/bench.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({ options: { from: { type: "string", default: path.join(here, "../bench/outputs") } } });
const from = path.resolve(values.from!);
const web = path.join(here, "../../../apps/web");
const pub = path.join(web, "public/bench");

const r = JSON.parse(await readFile(path.join(from, "results.json"), "utf8")) as BenchResults;
await mkdir(path.join(pub, "reference"), { recursive: true });
for (const b of r.brands.filter((b) => !b.error)) {
  await mkdir(path.join(pub, b.domain), { recursive: true });
  await copyFile(path.join(here, "../bench/reference", `${b.domain}.jpg`), path.join(pub, "reference", `${b.domain}.jpg`));
}
for (const p of r.pages) {
  const src = path.join(from, p.domain, `${p.condition}-${p.run}.jpg`);
  if (existsSync(src)) await copyFile(src, path.join(pub, p.domain, `${p.condition}-${p.run}.jpg`));
}
const slim = {
  ...r,
  pages: r.pages.map((p) => ({ ...p, measured: { ...p.measured, copy: p.measured.copy.slice(0, 400) }, toolCalls: p.toolCalls.map((t) => t.name) })),
  voice: r.voice.map(({ verdicts, ...v }) => ({ ...v, reasons: verdicts.map((x) => x.reason) })),
};
await writeFile(path.join(web, "data/bench.json"), JSON.stringify(slim) + "\n");
console.log(`published ${r.pages.length} pages for ${r.brands.length} brands (${r.model}) -> apps/web/data/bench.json`);
