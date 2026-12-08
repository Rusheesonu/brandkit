/**
 * Build the web app's example gallery from the eval brands.
 *   npm run gallery            from recorded snapshots (deterministic, no model)
 *   npm run gallery -- --live  fresh fetch with screenshots, so voice and visual use the model
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FileCache, MemoryCache } from "../src/cache.js";
import { extractBrand } from "../src/extract.js";
import { PlaywrightFetcher } from "../src/fetchers/playwright.js";
import { SnapshotFetcher } from "../src/fetchers/snapshot.js";
import { defaultProvider } from "../src/llm/anthropic.js";
import { BRANDS } from "../evals/brands.js";

const here = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile(path.resolve(here, "../../../.env"));
} catch {
  /* no .env */
}
const out = path.resolve(here, "../../../apps/web/data/kits");
const live = process.argv.includes("--live");
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
await mkdir(out, { recursive: true });

const liveFetcher = live ? new PlaywrightFetcher() : null;
const provider = live ? defaultProvider() : null;
let total = 0;
for (const b of BRANDS.filter((x) => !only.length || only.includes(x.domain))) {
  const fetcher = liveFetcher ?? new SnapshotFetcher(path.resolve(here, "../evals/snapshots", `${b.domain}.json.gz`));
  try {
    const kit = await extractBrand(b.domain, { fetcher, provider, cache: live ? new FileCache() : new MemoryCache(), maxUsd: 0.5 });
    await writeFile(path.join(out, `${b.domain}.json`), JSON.stringify(kit, null, 2));
    total += kit.meta.cost.usd;
    const skipped = kit.meta.skipped.map((s) => `${s.section}: ${s.reason}`).join("; ");
    console.log(`ok   ${b.domain.padEnd(18)} ${kit.colors.roles.primary} $${kit.meta.cost.usd.toFixed(4)} ${skipped}`);
  } catch (e) {
    console.log(`FAIL ${b.domain}: ${e instanceof Error ? e.message : e}`);
  }
}
await liveFetcher?.close();
console.log(`total model spend $${total.toFixed(4)}`);

// The web app's stats strip reads the eval baselines.
const read = async (f: string) => JSON.parse(await readFile(path.resolve(here, "../evals", f), "utf8").catch(() => "null"));
await writeFile(path.resolve(out, "../eval.json"), JSON.stringify({ dev: await read("baseline.json"), holdout: await read("baseline.holdout.json") }, null, 2));
