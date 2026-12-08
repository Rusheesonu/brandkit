#!/usr/bin/env node
import { Command } from "commander";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { renderCard } from "./card.js";
import { checkOnBrand } from "./check.js";
import { extractBrand, getCachedBrand, GENERATOR } from "./extract.js";
import { FirecrawlFetcher } from "./fetchers/firecrawl.js";
import { PlaywrightFetcher } from "./fetchers/playwright.js";
import type { Fetcher } from "./fetchers/types.js";
import { AnthropicProvider, defaultProvider } from "./llm/anthropic.js";
import { brandPrompt } from "./prompt.js";
import { brandKitJsonSchema, type BrandKit } from "./schema.js";
import { parseHex } from "./color.js";
import { reconcile, type ConflictReport } from "./conflicts.js";
import { fetchSources, parseRepoSpec } from "./sources/repo.js";

loadDotenv();

const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const dim = (s: string) => (tty ? `\x1b[2m${s}\x1b[0m` : s);
const bold = (s: string) => (tty ? `\x1b[1m${s}\x1b[0m` : s);
const swatch = (hex: string) => {
  const c = parseHex(hex);
  return tty && c ? `\x1b[48;2;${c.r};${c.g};${c.b}m    \x1b[0m` : "";
};

const program = new Command()
  .name("brandkit")
  .description("Turn a brand's website into a structured brand kit for agents.")
  .version(GENERATOR.split("@")[1]!);

program
  .command("extract", { isDefault: true })
  .argument("<url>", "website, e.g. stripe.com")
  .option("-o, --out <dir>", "output directory", ".")
  .option("--no-card", "skip the brand card image")
  .option("--no-llm", "deterministic only: no model calls for voice and visual style")
  .option("--max-usd <n>", "cap on model spend for this run (or BRANDKIT_MAX_USD)", process.env.BRANDKIT_MAX_USD ?? "0.50")
  .option("--timeout <s>", "wall-clock budget in seconds; returns partial results", "120")
  .option("--pages <n>", "pages to read, including the homepage", "4")
  .option("--fetcher <name>", "playwright | firecrawl", "playwright")
  .option("--model <id>", "model for the voice and vision passes")
  .option("--json", "print the kit as JSON to stdout instead of writing files")
  .action(async (url: string, o) => {
    const t0 = Date.now();
    const fetcher: Fetcher = o.fetcher === "firecrawl" ? new FirecrawlFetcher() : new PlaywrightFetcher();
    const provider = o.llm === false ? null : o.model ? new AnthropicProvider({ model: o.model }) : defaultProvider();
    const log = (s: string) => !o.json && process.stderr.write(dim(`  ${s}\n`));
    if (!provider && o.llm !== false && !o.json) process.stderr.write(dim("  No ANTHROPIC_API_KEY: voice and visual style will be measured without a model.\n"));
    try {
      const kit = await extractBrand(url, {
        fetcher,
        provider,
        maxUsd: parseFloat(o.maxUsd),
        timeoutMs: parseFloat(o.timeout) * 1000,
        maxPages: parseInt(o.pages, 10),
        onProgress: log,
      });
      if (o.json) {
        process.stdout.write(JSON.stringify(kit, null, 2) + "\n");
        return;
      }
      await mkdir(o.out, { recursive: true });
      const jsonPath = path.join(o.out, "brand.json");
      await writeFile(jsonPath, JSON.stringify(kit, null, 2));
      let cardPath: string | null = null;
      if (o.card !== false) {
        log("Rendering brand card");
        cardPath = path.join(o.out, "brand-card.png");
        await writeFile(cardPath, await renderCard(kit));
      }
      printSummary(kit, o.llm === false);
      console.log(`\n  ${bold("Wrote")} ${jsonPath}${cardPath ? ` and ${cardPath}` : ""} ${dim(`in ${((Date.now() - t0) / 1000).toFixed(1)}s`)}`);
    } catch (err) {
      console.error(`\n  brandkit: ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 1;
    } finally {
      await fetcher.close?.();
    }
  });

program
  .command("prompt")
  .argument("<domain>", "a domain you've already extracted")
  .option("--for <mode>", "writing | design | both", "both")
  .description("Print a compact system-prompt block for writing or designing on-brand")
  .action(async (domain: string, o) => {
    const kit = await requireKit(domain);
    console.log(brandPrompt(kit, { for: o.for }));
  });

program
  .command("check")
  .argument("<domain>", "a domain you've already extracted")
  .option("-t, --text <text>", "copy to check")
  .option("-c, --colors <hexes>", "comma-separated colors to check, e.g. '#635bff,#ffffff'")
  .description("Score text or colors against a brand and list specific fixes")
  .action(async (domain: string, o) => {
    const kit = await requireKit(domain);
    const report = await checkOnBrand(kit, { text: o.text, colors: o.colors?.split(",").map((s: string) => s.trim()) }, defaultProvider());
    console.log(JSON.stringify(report, null, 2));
  });

program
  .command("conflicts")
  .argument("<domain>", "a domain you've already extracted")
  .requiredOption("-r, --repo <spec...>", "token files: owner/name[@ref]:path[,path] (repeat for several repos)")
  .option("--json", "print the report as JSON")
  .description("Compare the site with the design tokens its repo declares, citing both sides")
  .action(async (domain: string, o) => {
    const kit = await requireKit(domain);
    const report = reconcile(kit, await fetchSources((o.repo as string[]).map(parseRepoSpec)));
    if (o.json) console.log(JSON.stringify(report, null, 2));
    else printConflicts(report);
  });

program
  .command("mcp")
  .description("Run the MCP server (stdio by default)")
  .option("--http", "serve Streamable HTTP instead of stdio")
  .option("--port <n>", "HTTP port", "3333")
  .action(async (o) => {
    const { startStdio, startHttp } = await import("./mcp/server.js");
    if (o.http) await startHttp(parseInt(o.port, 10));
    else await startStdio();
  });

program
  .command("schema")
  .description("Print the brand kit JSON Schema")
  .action(() => console.log(JSON.stringify(brandKitJsonSchema(), null, 2)));

await program.parseAsync();

async function requireKit(domain: string): Promise<BrandKit> {
  const kit = await getCachedBrand(domain);
  if (!kit) {
    console.error(`No kit cached for ${domain}. Run: brandkit ${domain}`);
    process.exit(1);
  }
  return kit;
}

function printSummary(kit: BrandKit, llmOff = false) {
  const r = kit.colors.roles;
  console.log(`\n  ${bold(kit.name)} ${dim(kit.url)}\n`);
  for (const [role, hex] of Object.entries(r)) if (hex) console.log(`  ${swatch(hex)} ${role.padEnd(11)} ${hex}`);
  console.log();
  for (const f of kit.typography.fonts) console.log(`  ${f.role.padEnd(16)} ${bold(f.family)} ${dim(`${f.weights.join("/")} · ${f.source.kind}`)}`);
  const logo = kit.logo.primary;
  console.log(`  ${"logo".padEnd(16)} ${logo ? `${logo.kind}, ${logo.format}${logo.url ? ` ${dim(logo.url.slice(0, 70))}` : " (inline)"}` : dim("not found")}`);
  const v = kit.voice;
  console.log(`  ${"voice".padEnd(16)} ${v.traits.length ? v.traits.map((t) => t.trait).join(", ") : dim(`${v.sentenceStyle.avgWords} words/sentence, grade ${v.sentenceStyle.readingGrade}, ${v.sentenceStyle.person} person`)}`);
  const c = kit.meta.cost;
  console.log(`\n  ${dim(`${kit.pages.length} pages · ${(kit.meta.durationMs / 1000).toFixed(1)}s · ${c.modelCalls} model calls · $${c.usd.toFixed(4)}${c.cached ? " (cached)" : ""}`)}`);
  if (llmOff) console.log(`  ${dim("voice and visual measured in code (--no-llm)")}`);
  else for (const s of kit.meta.skipped) console.log(`  ${dim(`skipped ${s.section}: ${s.reason}`)}`);
  for (const w of kit.meta.warnings) console.log(`  ${dim(`note: ${w}`)}`);
}

function loadDotenv() {
  for (const dir of [process.cwd(), path.resolve(process.cwd(), ".."), path.resolve(process.cwd(), "../..")]) {
    try {
      process.loadEnvFile(path.join(dir, ".env"));
      return;
    } catch {
      /* no .env here */
    }
  }
}

function printConflicts(r: ConflictReport) {
  const paint = (code: number, s: string) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
  const mark = { agrees: paint(32, "="), drift: paint(33, "~"), "site-only": paint(36, "+"), "repo-only": paint(35, "-") };
  console.log(`\n  ${bold(r.domain)} vs ${r.repo} ${dim(r.sha ? `@ ${r.sha.slice(0, 12)}` : "")}\n`);
  for (const i of r.items) {
    console.log(`  ${mark[i.status]} ${i.subject.padEnd(13)} ${i.note}`);
    if (i.status !== "agrees") {
      if (i.site) console.log(dim(`      site  ${i.site.value}  ${i.site.where}`));
      if (i.repo) console.log(dim(`      repo  ${i.repo.value}  ${i.repo.url ?? i.repo.where}`));
    }
  }
  const s = r.summary;
  console.log(`\n  ${s.agrees} agree · ${s.drift} drift · ${s.siteOnly} only on the site · ${s.repoOnly} only in the repo`);
  for (const w of r.warnings) console.log(dim(`  note: ${w}`));
}
