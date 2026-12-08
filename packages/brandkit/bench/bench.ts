/**
 * BrandBench: does brand context make an agent's work on-brand?
 *
 * For each brand, the same model designs the same hero section three times over: with no
 * brand context, with a design.md, and with brandkit's MCP tools. Every page is rendered in
 * a real browser and scored three ways: deterministic checks of the colors and fonts it
 * actually renders against independent gold labels, a blind visual judge against the real
 * homepage, and a blind pairwise voice judge that sees every pair in both orders.
 *
 * Everything a run produces is written to disk as it goes, so a crashed or capped run
 * resumes where it stopped, and --score-only re-scores saved pages without model calls.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { chromium, type Browser } from "playwright";
import { MemoryCache } from "../src/cache.js";
import { extractBrand } from "../src/extract.js";
import { SnapshotFetcher } from "../src/fetchers/snapshot.js";
import type { SiteSnapshot } from "../src/fetchers/types.js";
import type { LlmProvider } from "../src/llm/provider.js";
import { BrandKit } from "../src/schema.js";
import type { GoldBrand } from "../evals/run.js";
import { CONDITIONS, generate, writeDesignMd, type Condition, type Generation } from "./conditions.js";
import { askFamiliarity, judgeVisual, judgeVoice, realLines, type VisualVerdict, type VoiceVerdict } from "./judge.js";
import { Ledger, type Model } from "./model.js";
import { renderPage, type Measured } from "./render.js";
import { bootstrap, colorOk, FIELDS, fontOk, mean, scorePage, type Field, type FieldScores } from "./score.js";

export const BENCH_VERSION = "1.0";

export interface PageRecord {
  domain: string;
  condition: Condition;
  run: number;
  measured: Measured;
  fields: FieldScores;
  /** Share of the five fields that match gold, 0..1. */
  fieldScore: number;
  visual: VisualVerdict | null;
  toolCalls: Generation["toolCalls"];
  contextChars: number;
  turns: number;
  usd: number;
}

export interface VoiceRecord {
  domain: string;
  run: number;
  pair: [Condition, Condition];
  /** Verdict with pair[0] shown as A, then with pair[1] shown as A. */
  verdicts: [VoiceVerdict, VoiceVerdict];
  /** The judge picked the same page in both orders (or tied twice). */
  consistent: boolean;
  /** Winner when consistent, else "tie": a judge that flips with the order has no preference. */
  winner: Condition | "tie";
}

export interface BrandRecord {
  domain: string;
  name: string;
  /** The model already knew the brand's primary color or typeface before seeing any context. */
  familiar: boolean;
  recall: { primary: string | null; font: string | null };
  error?: string;
}

export interface ConditionSummary {
  fieldAccuracy: number;
  fieldCi: [number, number];
  perField: Record<Field, number>;
  visual: number;
  visualCi: [number, number];
  /** Share of pairwise voice comparisons won, ties counted as half. */
  voiceWinRate: number;
  pages: number;
}

export interface BenchResults {
  version: string;
  model: string;
  judgeModel: string;
  runs: number;
  createdAt: string;
  brands: BrandRecord[];
  pages: PageRecord[];
  voice: VoiceRecord[];
  summary: Record<"all" | "familiar" | "unfamiliar", Record<Condition, ConditionSummary> & { brands: number }>;
  judge: { voiceConsistency: number; voiceComparisons: number };
  cost: { totalUsd: number; phases: Ledger["phases"] };
}

export interface BenchOptions {
  brands: { domain: string }[];
  gold: Record<string, GoldBrand>;
  model: Model;
  judge: LlmProvider;
  /** Used for the brand kit's own voice and visual passes. null runs them heuristically. */
  kitProvider: LlmProvider | null;
  runs: number;
  outDir: string;
  snapshotDir: string;
  referenceDir: string;
  scoreOnly?: boolean;
  maxUsd?: number;
  concurrency?: number;
  log?: (line: string) => void;
}

class BudgetExceeded extends Error {}

const readJson = async <T>(p: string): Promise<T | null> => (existsSync(p) ? (JSON.parse(await readFile(p, "utf8")) as T) : null);
const writeJson = (p: string, v: unknown) => writeFile(p, JSON.stringify(v, null, 2) + "\n");

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    for (let x = queue.shift(); x !== undefined; x = queue.shift()) await fn(x);
  }));
}

export async function runBench(o: BenchOptions): Promise<BenchResults> {
  const log = o.log ?? (() => {});
  const ledger = new Ledger();
  const guard = () => {
    if (o.maxUsd !== undefined && ledger.usd > o.maxUsd) throw new BudgetExceeded(`Spent $${ledger.usd.toFixed(2)}, over the $${o.maxUsd} cap`);
  };
  const browser: Browser = await chromium.launch();
  const brands: BrandRecord[] = [];
  const pages: PageRecord[] = [];
  const voice: VoiceRecord[] = [];
  try {
    await pool(o.brands, o.concurrency ?? 3, async ({ domain }) => {
      const gold = o.gold[domain];
      if (!gold) return log(`skip ${domain}: no gold labels`);
      const dir = path.join(o.outDir, domain);
      await mkdir(dir, { recursive: true });
      try {
        const r = await benchBrand(o, browser, ledger, guard, domain, gold, dir, log);
        brands.push(r.brand);
        pages.push(...r.pages);
        voice.push(...r.voice);
      } catch (e) {
        if (e instanceof BudgetExceeded) throw e;
        const error = e instanceof Error ? e.message : String(e);
        log(`FAIL ${domain}: ${error}`);
        brands.push({ domain, name: domain, familiar: false, recall: { primary: null, font: null }, error });
      }
    });
  } finally {
    await browser.close();
  }
  const order = new Map(o.brands.map((b, i) => [b.domain, i]));
  brands.sort((a, b) => order.get(a.domain)! - order.get(b.domain)!);
  pages.sort((a, b) => order.get(a.domain)! - order.get(b.domain)! || CONDITIONS.indexOf(a.condition) - CONDITIONS.indexOf(b.condition) || a.run - b.run);
  const results: BenchResults = {
    version: BENCH_VERSION,
    model: o.model.id,
    judgeModel: o.judge.model,
    runs: o.runs,
    createdAt: new Date().toISOString(),
    brands,
    pages,
    voice,
    summary: {
      all: summarize(brands.filter((b) => !b.error), pages, voice),
      familiar: summarize(brands.filter((b) => !b.error && b.familiar), pages, voice),
      unfamiliar: summarize(brands.filter((b) => !b.error && !b.familiar), pages, voice),
    },
    judge: { voiceConsistency: voice.length ? voice.filter((v) => v.consistent).length / voice.length : NaN, voiceComparisons: voice.length },
    cost: { totalUsd: ledger.usd, phases: ledger.phases },
  };
  return results;
}

async function benchBrand(
  o: BenchOptions,
  browser: Browser,
  ledger: Ledger,
  guard: () => void,
  domain: string,
  gold: GoldBrand,
  dir: string,
  log: (l: string) => void,
) {
  const site = JSON.parse(gunzipSync(await readFile(path.join(o.snapshotDir, `${domain}.json.gz`))).toString("utf8")) as SiteSnapshot;
  const reference = await readFile(path.join(o.referenceDir, `${domain}.jpg`));
  // Recorded snapshots carry no screenshot. Give brandkit's visual pass the same reference
  // image the design.md writer sees, so neither condition sees more of the page than the other.
  if (!site.pages[0]!.screenshot) {
    site.pages[0]!.screenshot = reference.toString("base64");
    site.pages[0]!.screenshotMediaType = "image/jpeg";
  }

  // 1. The brand kit, extracted from the same recorded snapshot every condition sees.
  const kitPath = path.join(dir, "kit.json");
  let kit = await readJson<BrandKit>(kitPath);
  if (!kit && !o.scoreOnly) {
    kit = await extractBrand(domain, { fetcher: new SnapshotFetcher(site), provider: o.kitProvider, cache: new MemoryCache(), maxUsd: 0.5 });
    ledger.add("brand-kit", { input: kit.meta.cost.inputTokens, output: kit.meta.cost.outputTokens, usd: kit.meta.cost.usd });
    await writeJson(kitPath, kit);
  }
  if (!kit) throw new Error("no saved kit (run without --score-only first)");
  kit = BrandKit.parse(kit);

  // 2. What the model already knows, asked cold. Splits results into familiar and unfamiliar brands.
  const recallPath = path.join(dir, "recall.json");
  let recall = await readJson<BrandRecord["recall"]>(recallPath);
  if (!recall && !o.scoreOnly) {
    // Asked of the judge, which is the same model as the generator in live runs.
    recall = await askFamiliarity(o.judge, ledger, domain);
    await writeJson(recallPath, recall);
  }
  recall ??= { primary: null, font: null };
  const familiar = colorOk(recall.primary, gold.primary) || fontOk(recall.font, [...gold.headingFont, ...gold.bodyFont]);

  // 3. The design.md baseline.
  const mdPath = path.join(dir, "design.md");
  let designMd = existsSync(mdPath) ? await readFile(mdPath, "utf8") : null;
  if (designMd === null && !o.scoreOnly) {
    designMd = await writeDesignMd(o.model, ledger, site, reference);
    await writeFile(mdPath, designMd + "\n");
    guard();
  }

  // 4. Generate, render, score and judge every page.
  const pages: PageRecord[] = [];
  for (let run = 1; run <= o.runs; run++) {
    for (const condition of CONDITIONS) {
      const base = path.join(dir, `${condition}-${run}`);
      let gen = await readJson<Omit<Generation, "html">>(`${base}.gen.json`);
      let html = existsSync(`${base}.html`) ? await readFile(`${base}.html`, "utf8") : null;
      if ((!gen || html === null) && !o.scoreOnly) {
        const g = await generate(o.model, ledger, condition, kit, designMd);
        ({ html, ...gen } = g);
        await writeFile(`${base}.html`, html);
        await writeJson(`${base}.gen.json`, gen);
        guard();
      }
      if (!gen || html === null) continue;
      const { measured, screenshot } = await renderPage(browser, html);
      await writeFile(`${base}.jpg`, screenshot);
      let visual = await readJson<VisualVerdict>(`${base}.visual.json`);
      if (!visual && !o.scoreOnly) {
        visual = await judgeVisual(o.judge, ledger, kit.name, reference, screenshot);
        await writeJson(`${base}.visual.json`, visual);
        guard();
      }
      const fields = scorePage(measured, gold);
      pages.push({
        domain,
        condition,
        run,
        measured,
        fields,
        fieldScore: FIELDS.filter((f) => fields[f]).length / FIELDS.length,
        visual,
        toolCalls: gen.toolCalls,
        contextChars: gen.contextChars,
        turns: gen.turns,
        usd: gen.usd,
      });
    }
  }

  // 5. Pairwise voice, each pair in both orders.
  const voice: VoiceRecord[] = [];
  const lines = realLines(site.pages[0]?.copy ?? []);
  const copyOf = (c: Condition, run: number) => pages.find((p) => p.condition === c && p.run === run)?.measured.copy;
  const PAIRS: [Condition, Condition][] = [["brandkit-mcp", "none"], ["brandkit-mcp", "design-md"], ["design-md", "none"]];
  for (let run = 1; run <= o.runs && lines.length >= 2; run++) {
    for (const pair of PAIRS) {
      const [x, y] = [copyOf(pair[0], run), copyOf(pair[1], run)];
      if (!x || !y) continue;
      const p = path.join(dir, `voice-${pair[0]}-vs-${pair[1]}-${run}.json`);
      let verdicts = await readJson<[VoiceVerdict, VoiceVerdict]>(p);
      if (!verdicts && !o.scoreOnly) {
        verdicts = [await judgeVoice(o.judge, ledger, kit.name, lines, x, y), await judgeVoice(o.judge, ledger, kit.name, lines, y, x)];
        await writeJson(p, verdicts);
        guard();
      }
      if (!verdicts) continue;
      const first = verdicts[0].winner === "A" ? pair[0] : verdicts[0].winner === "B" ? pair[1] : "tie";
      const second = verdicts[1].winner === "A" ? pair[1] : verdicts[1].winner === "B" ? pair[0] : "tie";
      const consistent = first === second;
      voice.push({ domain, run, pair, verdicts, consistent, winner: consistent ? first : "tie" });
    }
  }
  log(`ok   ${domain.padEnd(18)} ${CONDITIONS.map((c) => `${c} ${pct(mean(pages.filter((p) => p.condition === c).map((p) => p.fieldScore)))}`).join("  ")}${familiar ? "  (familiar)" : ""}`);
  return { brand: { domain, name: kit.name, familiar, recall } satisfies BrandRecord, pages, voice };
}

export const pct = (x: number) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : "–");

export function summarize(brands: BrandRecord[], pages: PageRecord[], voice: VoiceRecord[]) {
  const keep = new Set(brands.map((b) => b.domain));
  const ps = pages.filter((p) => keep.has(p.domain));
  const vs = voice.filter((v) => keep.has(v.domain));
  const perBrand = (c: Condition, f: (p: PageRecord) => number | null) =>
    [...keep].map((d) => ps.filter((p) => p.domain === d && p.condition === c).map(f).filter((x): x is number => x !== null));
  const out = { brands: keep.size } as Record<Condition, ConditionSummary> & { brands: number };
  for (const c of CONDITIONS) {
    const mine = ps.filter((p) => p.condition === c);
    const field = perBrand(c, (p) => p.fieldScore);
    const vis = perBrand(c, (p) => p.visual?.score ?? null);
    const comps = vs.filter((v) => v.pair.includes(c));
    out[c] = {
      fieldAccuracy: mean(field.flat()),
      fieldCi: bootstrap(field),
      perField: Object.fromEntries(FIELDS.map((f) => [f, mean(mine.map((p) => (p.fields[f] ? 1 : 0)))])) as Record<Field, number>,
      visual: mean(vis.flat()),
      visualCi: bootstrap(vis),
      voiceWinRate: comps.length ? comps.reduce((s, v) => s + (v.winner === c ? 1 : v.winner === "tie" ? 0.5 : 0), 0) / comps.length : NaN,
      pages: mine.length,
    };
  }
  return out;
}
