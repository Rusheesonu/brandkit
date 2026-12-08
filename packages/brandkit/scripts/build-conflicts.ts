/**
 * Compare each brand's site with its published design tokens: npm run conflicts
 * Writes apps/web/data/conflicts/<domain>.json for the site, and prints a summary.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { reconcile } from "../src/conflicts.js";
import { extractBrand } from "../src/extract.js";
import { MemoryCache } from "../src/cache.js";
import { SnapshotFetcher } from "../src/fetchers/snapshot.js";
import { fetchSources, parseRepoSpec } from "../src/sources/repo.js";
import { BrandKit } from "../src/schema.js";
import { CONFLICT_SOURCES } from "../evals/conflict-sources.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, "../../../apps/web/data/conflicts");
await mkdir(out, { recursive: true });
const only = process.argv.slice(2);

for (const [domain, { specs, closeness }] of Object.entries(CONFLICT_SOURCES)) {
  if (only.length && !only.includes(domain)) continue;
  const galleryKit = await readFile(path.resolve(here, `../../../apps/web/data/kits/${domain}.json`), "utf8").catch(() => null);
  const kit = galleryKit
    ? BrandKit.parse(JSON.parse(galleryKit))
    : await extractBrand(domain, { fetcher: new SnapshotFetcher(path.resolve(here, "../evals/snapshots", `${domain}.json.gz`)), provider: null, cache: new MemoryCache() });
  const sources = await fetchSources(specs.map(parseRepoSpec));
  const report = { ...reconcile(kit, sources), closeness };
  await writeFile(path.join(out, `${domain}.json`), JSON.stringify(report, null, 2) + "\n");
  const s = report.summary;
  console.log(`${domain.padEnd(16)} ${String(sources.tokens.length).padStart(4)} tokens  agrees ${s.agrees}  drift ${s.drift}  site-only ${s.siteOnly}  repo-only ${s.repoOnly}${report.warnings.length ? `  (${report.warnings.length} warnings)` : ""}`);
  for (const i of report.items) if (i.status !== "agrees") console.log(`    ${i.status.padEnd(9)} ${i.subject.padEnd(13)} ${i.note}`);
  for (const w of report.warnings) console.log(`    ! ${w}`);
}
