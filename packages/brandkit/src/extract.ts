import { FileCache, sha256, type Cache } from "./cache.js";
import { extractColors } from "./extract/colors.js";
import { extractLogo } from "./extract/logo.js";
import { extractTypography } from "./extract/typography.js";
import { extractVisual } from "./extract/visual.js";
import { extractVoice } from "./extract/voice.js";
import { PlaywrightFetcher } from "./fetchers/playwright.js";
import type { Fetcher, SiteSnapshot } from "./fetchers/types.js";
import { defaultProvider } from "./llm/anthropic.js";
import type { LlmProvider } from "./llm/provider.js";
import { ModelRunner } from "./llm/run.js";
import { BrandKit, SCHEMA_VERSION, type Section } from "./schema.js";
import { domainOf, normalizeUrl } from "./url.js";

export const GENERATOR = "brandkit@0.1.0";

export interface ExtractOptions {
  fetcher?: Fetcher;
  /** null disables model calls entirely (deterministic run). Defaults to Anthropic when a key is set. */
  provider?: LlmProvider | null;
  cache?: Cache;
  /** Hard cap on model spend for this run, in USD. */
  maxUsd?: number;
  /** Wall-clock budget for the whole run. Sections that don't fit are skipped, not failed. */
  timeoutMs?: number;
  maxPages?: number;
  onProgress?: (step: string) => void;
}

/** Hash only what the extractors read, so cosmetic churn (nonces, timestamps) doesn't bust the cache. */
export function contentHashOf(site: SiteSnapshot): string {
  const digest = site.pages.map((p) => ({
    u: new URL(p.finalUrl).pathname,
    c: p.copy.map((b) => b.text),
    v: p.cssVariables.map((v) => `${v.name}:${v.hex}`),
    e: p.elements.filter((e) => e.kind !== "text").map((e) => `${e.kind}|${e.color?.hex}|${e.backgroundColor?.hex}|${e.fontFamily}`).sort(),
    l: p.logoCandidates.map((l) => l.src ?? l.svg?.length),
  }));
  return sha256(JSON.stringify(digest)).slice(0, 32);
}

export function brandName(site: SiteSnapshot): string {
  const home = site.pages[0]!;
  const word = site.domain.split(".")[0]!;
  const fromMeta = home.meta["og:site_name"] ?? home.meta["application-name"] ?? home.meta["apple-mobile-web-app-title"] ?? home.manifest?.short_name ?? home.manifest?.name;
  if (fromMeta && fromMeta.length <= 40) return fromMeta.trim();
  const parts = home.title.split(/\s+[|–—:·-]\s+/).map((s) => s.trim()).filter(Boolean);
  const match = parts.find((p) => p.toLowerCase().replace(/[^a-z0-9]/g, "").includes(word.replace(/[^a-z0-9]/g, "")));
  if (match && match.length <= 40) return match;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export async function extractBrand(input: string, opts: ExtractOptions = {}): Promise<BrandKit> {
  const started = Date.now();
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const deadline = started + timeoutMs;
  const cache = opts.cache ?? new FileCache();
  const provider = opts.provider === undefined ? defaultProvider() : opts.provider;
  const ownsFetcher = !opts.fetcher;
  const fetcher = opts.fetcher ?? new PlaywrightFetcher();
  const progress = opts.onProgress ?? (() => {});
  const url = normalizeUrl(input);

  let site: SiteSnapshot;
  try {
    progress(`Loading ${url}`);
    site = await withTimeout(
      fetcher.fetch(url, { maxPages: opts.maxPages ?? 4, timeoutMs: Math.min(30_000, timeoutMs * 0.4), screenshots: true }),
      timeoutMs * 0.7,
      "Fetching the site timed out",
    );
  } finally {
    if (ownsFetcher) await fetcher.close?.();
  }

  const warnings = [...site.warnings];
  const skipped: { section: Section; reason: string }[] = [];
  const contentHash = contentHashOf(site);

  progress("Reading colors, fonts and logo");
  const colors = extractColors(site);
  const typography = extractTypography(site);
  const logo = extractLogo(site);
  if (!logo.primary) warnings.push("logo: no confident header logo found; favicon and og:image are still provided");
  if (!colors.roles.primary) warnings.push("colors: no clear primary color");

  const runner = provider ? new ModelRunner(provider, cache, opts.maxUsd ?? 0.5, deadline) : null;
  progress(runner ? `Asking ${provider!.model} about voice and visual style` : "Measuring voice and visual style (no model)");
  const [voiceRes, visualRes] = await Promise.all([
    extractVoice(site, runner, contentHash, warnings),
    extractVisual(site, runner, contentHash),
  ]);
  if (voiceRes.skipped) skipped.push({ section: "voice", reason: voiceRes.skipped });
  if (visualRes.skipped) skipped.push({ section: "visual", reason: visualRes.skipped });

  const home = site.pages[0]!;
  const kit: BrandKit = {
    $schema: `https://raw.githubusercontent.com/Rusheesonu/brandkit/main/packages/brandkit/schema/brandkit-${SCHEMA_VERSION}.json`,
    schemaVersion: SCHEMA_VERSION,
    domain: site.domain,
    name: brandName(site),
    url: home.finalUrl,
    description: home.meta["og:description"] ?? home.meta["description"] ?? null,
    extractedAt: new Date().toISOString(),
    contentHash,
    pages: site.pages.map((p) => ({ url: p.finalUrl, title: p.title, kind: p.kind })),
    colors,
    typography,
    logo,
    voice: voiceRes.voice,
    visual: visualRes.visual,
    meta: {
      generator: GENERATOR,
      fetcher: site.fetcher,
      durationMs: Date.now() - started,
      partial: skipped.some((s) => /timeout|budget|error/.test(s.reason)),
      skipped,
      warnings,
      cost: {
        usd: Math.round((runner?.usd ?? 0) * 10000) / 10000,
        inputTokens: runner?.inputTokens ?? 0,
        outputTokens: runner?.outputTokens ?? 0,
        modelCalls: runner?.calls ?? 0,
        cached: !!runner && runner.cacheHits > 0 && runner.calls === 0,
      },
      model: provider?.model ?? null,
    },
  };
  const valid = BrandKit.parse(kit);
  await cache.set(`kits/${site.domain}`, valid);
  return valid;
}

export async function getCachedBrand(domainOrUrl: string, cache: Cache = new FileCache()): Promise<BrandKit | null> {
  const kit = await cache.get<BrandKit>(`kits/${domainOf(domainOrUrl)}`);
  if (!kit) return null;
  const parsed = BrandKit.safeParse(kit);
  return parsed.success ? parsed.data : null;
}

export async function listCachedBrands(cache: Cache = new FileCache()): Promise<string[]> {
  return (await cache.list("kits")).map((k) => k.replace(/^kits\//, ""));
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  let t: NodeJS.Timeout;
  return Promise.race([p, new Promise<T>((_, rej) => (t = setTimeout(() => rej(new Error(message)), ms)))]).finally(() => clearTimeout(t));
}
