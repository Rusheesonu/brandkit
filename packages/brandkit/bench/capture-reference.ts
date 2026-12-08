/**
 * Homepage screenshots the visual judge compares against: npm run bench:reference [domain...]
 * 1440x900 first viewport, through the same browser path the extractor uses, saved as JPEG.
 */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PlaywrightFetcher } from "../src/fetchers/playwright.js";
import { BENCH_BRANDS } from "./brands.js";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "reference");
await mkdir(dir, { recursive: true });
const only = process.argv.slice(2);
const fetcher = new PlaywrightFetcher();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
for (const b of BENCH_BRANDS) {
  const out = path.join(dir, `${b.domain}.jpg`);
  if (only.length ? !only.includes(b.domain) : existsSync(out)) continue;
  const snap = await fetcher.fetch(b.domain, { maxPages: 1, timeoutMs: 30_000 }).catch((e) => (console.log(`FAIL ${b.domain} ${e}`), null));
  const png = snap?.pages[0]?.screenshot;
  if (!png) continue;
  // Re-encode as JPEG q80 through the browser: no image library needed.
  await page.setContent(`<body style="margin:0"><img src="data:image/png;base64,${png}" style="display:block">`);
  await page.waitForLoadState("load");
  await writeFile(out, await page.screenshot({ type: "jpeg", quality: 80, clip: { x: 0, y: 0, width: 1440, height: 900 } }));
  console.log(`ok   ${b.domain}`);
}
await browser.close();
await fetcher.close();
