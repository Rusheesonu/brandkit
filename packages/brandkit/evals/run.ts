/**
 * brandkit eval: scores the extractor against hand-verified gold labels.
 *
 *   npm run eval                     score recorded snapshots (offline, deterministic)
 *   npm run eval -- --live           re-fetch every site first (slow, sites drift)
 *   npm run eval -- --check          exit 1 if any field scores below evals/baseline.json
 *   npm run eval -- --holdout        score the held-out brands (never used for tuning)
 *   npm run eval -- --check --baseline main.json   compare against another baseline (CI uses main's)
 *   npm run eval -- --update-baseline
 *   npm run eval -- --markdown       print the README table
 *
 * Only deterministic fields are scored here (colors, fonts, logo), so the eval costs
 * nothing and CI can run it on every pull request.
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deltaE } from "../src/color.js";
import { extractColors } from "../src/extract/colors.js";
import { extractLogo } from "../src/extract/logo.js";
import { extractTypography, familyKey } from "../src/extract/typography.js";
import { PlaywrightFetcher } from "../src/fetchers/playwright.js";
import type { SiteSnapshot } from "../src/fetchers/types.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = new Set(process.argv.slice(2));

export interface GoldBrand {
  type: string;
  primary: string[];
  background: string[];
  text: string[];
  headingFont: string[];
  bodyFont: string[];
  logo: { kind: "svg" | "img" | "background"; urlIncludes: string | null; selectorHint: string | null };
  confidence: "high" | "medium";
  notes: string;
}

export const FIELDS = ["primary", "background", "text", "headingFont", "bodyFont", "logo"] as const;
type Field = (typeof FIELDS)[number];
type Verdict = { pass: boolean; got: string; want: string };

/** ΔE in OKLab under which two colors count as the same (≈ just-noticeable on screen). */
const COLOR_TOLERANCE = 0.04;

function colorMatch(got: string | null, want: string[]): Verdict {
  const best = got ? Math.min(...want.map((w) => deltaE(got, w))) : Infinity;
  return { pass: best < COLOR_TOLERANCE, got: got ?? "none", want: want.join(" | ") };
}

function fontMatch(got: string | undefined, want: string[]): Verdict {
  const g = got ? familyKey(got) : "";
  const pass = !!g && want.some((w) => {
    const k = familyKey(w);
    return k === g || (k.length >= 4 && g.startsWith(k)) || (g.length >= 4 && k.startsWith(g));
  });
  return { pass, got: got ?? "none", want: want.join(" | ") };
}

export function scoreBrand(site: SiteSnapshot, gold: GoldBrand): Record<Field, Verdict> {
  const colors = extractColors(site);
  const type = extractTypography(site);
  const logo = extractLogo(site);
  const font = (role: "heading" | "body") => type.fonts.find((f) => f.role === role)?.family;

  const p = logo.primary;
  const kind = p ? (p.svg ? "svg" : "img") : "none";
  const wantKind = gold.logo.kind === "background" ? "img" : gold.logo.kind;
  // Identify the chosen element by its selector plus its link's aria-label/alt text,
  // which is how the gold labels name it ("Airbnb homepage").
  const chosen = site.pages[0]!.logoCandidates.find((c) => c.selector === p?.evidence[0]?.selector);
  const sel = `${p?.evidence[0]?.selector ?? ""} ${chosen?.hint ?? ""} ${chosen?.alt ?? ""}`.toLowerCase();
  const url = (p?.url ?? "").toLowerCase();
  const urlOk = gold.logo.urlIncludes ? url.includes(gold.logo.urlIncludes.toLowerCase()) : false;
  const selOk = gold.logo.selectorHint ? sel.includes(gold.logo.selectorHint.toLowerCase()) : false;
  const located = urlOk || selOk || (!gold.logo.urlIncludes && !gold.logo.selectorHint);
  const logoV: Verdict = {
    pass: kind === wantKind && located,
    got: p ? `${kind} ${p.url ? p.url.split("/").pop()!.slice(0, 40) : sel.split(" > ").pop()}` : "none",
    want: `${gold.logo.kind} ${gold.logo.urlIncludes ?? gold.logo.selectorHint ?? ""}`,
  };

  return {
    primary: colorMatch(colors.roles.primary, gold.primary),
    background: colorMatch(colors.roles.background, gold.background),
    text: colorMatch(colors.roles.text, gold.text),
    headingFont: fontMatch(font("heading"), gold.headingFont),
    bodyFont: fontMatch(font("body"), gold.bodyFont),
    logo: logoV,
  };
}

async function loadSnapshot(domain: string): Promise<SiteSnapshot | null> {
  try {
    return JSON.parse(gunzipSync(await readFile(path.join(here, "snapshots", `${domain}.json.gz`))).toString("utf8"));
  } catch {
    return null;
  }
}

export interface EvalResult {
  date: string;
  mode: "snapshots" | "live";
  brands: number;
  fields: Record<Field, number>;
  overall: number;
  perBrand: Record<string, Record<Field, Verdict>>;
  missing: string[];
}

export async function runEval(live = false, split: "dev" | "holdout" = "dev"): Promise<EvalResult> {
  const gold = JSON.parse(await readFile(path.join(here, split === "holdout" ? "gold.holdout.json" : "gold.json"), "utf8")) as { brands: Record<string, GoldBrand> };
  const perBrand: EvalResult["perBrand"] = {};
  const missing: string[] = [];
  const fetcher = live ? new PlaywrightFetcher() : null;
  for (const [domain, g] of Object.entries(gold.brands)) {
    const site: SiteSnapshot | null = fetcher
      ? await fetcher.fetch(domain, { maxPages: 4, screenshots: false }).catch(() => null)
      : await loadSnapshot(domain);
    if (!site) {
      missing.push(domain);
      continue;
    }
    perBrand[domain] = scoreBrand(site, g);
  }
  await fetcher?.close();
  const n = Object.keys(perBrand).length;
  const fields = Object.fromEntries(
    FIELDS.map((f) => [f, n ? Object.values(perBrand).filter((b) => b[f].pass).length / n : 0]),
  ) as Record<Field, number>;
  const overall = FIELDS.reduce((s, f) => s + fields[f], 0) / FIELDS.length;
  return { date: new Date().toISOString().slice(0, 10), mode: live ? "live" : "snapshots", brands: n, fields, overall, perBrand, missing };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function markdown(r: EvalResult): string {
  const head = `| Brand | ${FIELDS.map(label).join(" | ")} |\n|---|${FIELDS.map(() => ":-:").join("|")}|`;
  const rows = Object.entries(r.perBrand).map(([d, v]) => `| ${d} | ${FIELDS.map((f) => (v[f].pass ? "✓" : "✗")).join(" | ")} |`);
  const total = `| **Accuracy (${r.brands} brands)** | ${FIELDS.map((f) => `**${pct(r.fields[f])}**`).join(" | ")} |`;
  return [head, ...rows, total].join("\n");
}

function label(f: Field) {
  return { primary: "Primary", background: "Background", text: "Text", headingFont: "Heading font", bodyFont: "Body font", logo: "Logo" }[f];
}

async function main() {
  const split = args.has("--holdout") ? "holdout" : "dev";
  const r = await runEval(args.has("--live"), split);
  // Output format and the regression gate are independent: CI wants markdown AND a failing exit code.
  if (args.has("--markdown")) console.log(markdown(r));
  else if (args.has("--json")) console.log(JSON.stringify(r, null, 2));
  else printTable(r, split);
  await gate(r, split);
}

function printTable(r: EvalResult, split: string) {
  const tty = process.stdout.isTTY;
  const ok = (b: boolean) => (tty ? (b ? "\x1b[32m✓\x1b[0m" : "\x1b[31m✗\x1b[0m") : b ? "✓" : "✗");
  console.log(`\nbrandkit eval · ${split} set · ${r.brands} brands · ${r.mode}\n`);
  console.log(`${"".padEnd(18)}${FIELDS.map((f) => label(f).padEnd(13)).join("")}`);
  for (const [d, v] of Object.entries(r.perBrand)) console.log(`${d.padEnd(18)}${FIELDS.map((f) => `${ok(v[f].pass)}            `).join("")}`);
  console.log(`\n${"accuracy".padEnd(18)}${FIELDS.map((f) => pct(r.fields[f]).padEnd(13)).join("")}`);
  console.log(`overall ${pct(r.overall)}`);
  if (r.missing.length) console.log(`missing snapshots: ${r.missing.join(", ")}`);
  if (args.has("--verbose") || args.has("-v")) {
    console.log("\nMisses:");
    for (const [d, v] of Object.entries(r.perBrand))
      for (const f of FIELDS) if (!v[f].pass) console.log(`  ${d.padEnd(18)} ${f.padEnd(12)} got ${v[f].got}  want ${v[f].want}`);
  }
}

async function gate(r: EvalResult, split: string) {

  // --baseline <file> lets CI compare a pull request against main's baseline, not its own copy.
  const argv = process.argv.slice(2);
  const explicit = argv.includes("--baseline") ? argv[argv.indexOf("--baseline") + 1] : undefined;
  const baselinePath = explicit ? path.resolve(explicit) : path.join(here, split === "holdout" ? "baseline.holdout.json" : "baseline.json");
  if (args.has("--update-baseline")) {
    await writeFile(baselinePath, JSON.stringify({ date: r.date, brands: r.brands, fields: r.fields, overall: r.overall }, null, 2) + "\n");
    console.log(`\nBaseline updated: ${baselinePath}`);
  }
  if (args.has("--check")) {
    const base = JSON.parse(await readFile(baselinePath, "utf8")) as Pick<EvalResult, "fields" | "overall">;
    const drops = FIELDS.filter((f) => r.fields[f] + 1e-9 < base.fields[f]);
    if (drops.length || r.overall + 1e-9 < base.overall) {
      console.error(`\nEval regression vs baseline: ${drops.map((f) => `${f} ${pct(base.fields[f])} -> ${pct(r.fields[f])}`).join(", ") || `overall ${pct(base.overall)} -> ${pct(r.overall)}`}`);
      process.exit(1);
    }
    console[args.has("--json") ? "error" : "log"](`\nNo regression vs baseline (overall ${pct(base.overall)} -> ${pct(r.overall)}).`);
  }
}

const files = await readdir(here);
if (files.includes("gold.json") && process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main();
