/**
 * Record fresh snapshots of every gold brand: npm run eval:record [domain...]
 * Snapshots make the eval offline and deterministic. Re-record when sites change
 * (and re-verify the gold labels for any brand whose site was redesigned).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PlaywrightFetcher } from "../src/fetchers/playwright.js";
import { BENCH_EXTRA, BRANDS, HOLDOUT } from "./brands.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const only = process.argv.slice(2);
const all = [...BRANDS, ...HOLDOUT, ...BENCH_EXTRA];
const targets = only.length ? all.filter((b) => only.includes(b.domain)) : all;
const fetcher = new PlaywrightFetcher();
await mkdir(path.join(here, "snapshots"), { recursive: true });
await mkdir(path.join(here, "review"), { recursive: true });

let i = 0;
async function worker() {
  while (i < targets.length) {
    const b = targets[i++]!;
    const t = Date.now();
    try {
      const snap = await fetcher.fetch(b.domain, { maxPages: 4, timeoutMs: 30_000 });
      const shot = snap.pages[0]?.screenshot;
      if (shot) await writeFile(path.join(here, "review", `${b.domain}.png`), Buffer.from(shot, "base64"));
      for (const p of snap.pages) delete p.screenshot;
      await writeFile(path.join(here, "snapshots", `${b.domain}.json.gz`), gzipSync(JSON.stringify(snap)));
      console.log(`ok   ${b.domain.padEnd(18)} ${snap.pages.length} pages ${Date.now() - t}ms ${snap.warnings.join("; ")}`);
    } catch (e) {
      console.log(`FAIL ${b.domain.padEnd(18)} ${e instanceof Error ? e.message : e}`);
    }
  }
}
await Promise.all([worker(), worker(), worker()]);
await fetcher.close();
