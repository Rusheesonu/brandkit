import type { Browser, BrowserContext, Page } from "playwright";
import { COLLECTOR_SOURCE, PALETTE_SOURCE } from "./collector.js";
import type { FetchOptions, Fetcher, PageKind, PageSnapshot, SiteSnapshot } from "./types.js";
import { normalizeUrl, domainOf } from "../url.js";
import { fontFaces as parseFontFaces, rootVariableNames, RESOLVE_VARS_SOURCE } from "./css.js";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

/** Hide cookie and consent overlays so screenshots and the palette show the brand, not the banner. */
const HIDE_OVERLAYS = `
#onetrust-consent-sdk, #onetrust-banner-sdk, #CybotCookiebotDialog, #truste-consent-track,
.cc-window, .cookie-banner, [id*="cookie-banner" i], [class*="cookie-banner" i], [class*="CookieBanner"],
[id*="consent" i][role="dialog"], [class*="consent-banner" i], #usercentrics-root, .osano-cm-window,
#hs-eu-cookie-confirmation, [aria-label*="cookie" i][role="dialog"], [data-testid*="cookie" i]
{ display: none !important; visibility: hidden !important; }
html, body { overflow: auto !important; }
`;

/** Pages worth visiting after the homepage, best first. */
const PAGE_PATTERNS: { kind: PageKind; re: RegExp }[] = [
  { kind: "about", re: /^\/(about|about-us|company|our-story|story|mission|who-we-are)\/?$/i },
  { kind: "pricing", re: /^\/(pricing|plans|price)\/?$/i },
  { kind: "product", re: /^\/(product|products|features|platform|solutions|how-it-works|overview|shop|store)(\/[^/]*)?\/?$/i },
];

export function pickPages(links: { href: string; text: string }[], home: string, max: number) {
  const homePath = new URL(home).pathname.replace(/\/$/, "");
  const picked: { url: string; kind: PageKind }[] = [];
  for (const { kind, re } of PAGE_PATTERNS) {
    const hit = links
      .map((l) => ({ l, path: new URL(l.href).pathname.replace(new RegExp(`^${homePath}`), "") || "/" }))
      .filter(({ path }) => re.test(path.replace(/^\/[a-z]{2}(-[a-z]{2})?(?=\/)/i, "")))
      .sort((a, b) => a.path.length - b.path.length)[0];
    if (hit && !picked.some((p) => p.url === hit.l.href)) picked.push({ url: hit.l.href, kind });
    if (picked.length >= max) break;
  }
  return picked;
}

export interface PlaywrightFetcherOptions {
  headless?: boolean;
  /** Reuse an existing browser instead of launching one. */
  browser?: Browser;
}

export class PlaywrightFetcher implements Fetcher {
  readonly name = "playwright";
  private browser: Browser | null;
  private ownsBrowser: boolean;

  constructor(private opts: PlaywrightFetcherOptions = {}) {
    this.browser = opts.browser ?? null;
    this.ownsBrowser = !opts.browser;
  }

  private async getBrowser(): Promise<Browser> {
    if (!this.browser) {
      const { chromium } = await import("playwright");
      this.browser = await chromium.launch({ headless: this.opts.headless ?? true }).catch((err: unknown) => {
        // First run on a new machine: Playwright is installed but its browser isn't.
        if (err instanceof Error && /Executable doesn't exist|playwright install/i.test(err.message))
          throw new Error("brandkit renders pages in Chromium, which isn't installed yet. Run once: npx playwright install chromium", { cause: err });
        throw err;
      });
    }
    return this.browser;
  }

  async fetch(input: string, opts: FetchOptions = {}): Promise<SiteSnapshot> {
    const url = normalizeUrl(input);
    const maxPages = opts.maxPages ?? 4;
    const timeoutMs = opts.timeoutMs ?? 25_000;
    const warnings: string[] = [];
    const browser = await this.getBrowser();
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      userAgent: UA,
      locale: "en-US",
      colorScheme: "light",
      reducedMotion: "reduce",
    });
    context.setDefaultTimeout(timeoutMs);
    try {
      let home: PageSnapshot;
      try {
        home = await this.snapshotPage(context, url, "home", opts, warnings);
      } catch (err) {
        // Some apex domains don't serve TLS or redirect; www. usually does.
        const u = new URL(url);
        if (u.hostname.startsWith("www.") || !/ERR_|HTTP 4|HTTP 5|Timeout/i.test(errMsg(err))) throw err;
        u.hostname = `www.${u.hostname}`;
        home = await this.snapshotPage(context, u.href, "home", opts, warnings);
      }
      const pages: PageSnapshot[] = [home];
      const extra = pickPages(home.internalLinks, home.finalUrl, maxPages - 1);
      const results = await Promise.allSettled(
        extra.map((p) => this.snapshotPage(context, p.url, p.kind, { ...opts, screenshots: false }, warnings)),
      );
      results.forEach((r, i) => {
        if (r.status === "fulfilled") pages.push(r.value);
        else warnings.push(`Skipped ${extra[i]!.url}: ${errMsg(r.reason)}`);
      });
      return { inputUrl: input, domain: domainOf(home.finalUrl), fetcher: this.name, pages, warnings };
    } finally {
      await context.close().catch(() => {});
    }
  }

  private async snapshotPage(
    context: BrowserContext,
    url: string,
    kind: PageKind,
    opts: FetchOptions,
    warnings: string[],
  ): Promise<PageSnapshot> {
    const page = await context.newPage();
    const timeoutMs = opts.timeoutMs ?? 25_000;
    try {
      const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
      if (resp && resp.status() >= 400) throw new Error(`HTTP ${resp.status()}`);
      // Give client-rendered sites a chance; never block on chatty analytics.
      await page.waitForLoadState("networkidle", { timeout: Math.min(8_000, timeoutMs / 2) }).catch(() => {});
      await page.evaluate(() => document.fonts?.ready).catch(() => {});
      await page.addStyleTag({ content: HIDE_OVERLAYS }).catch(() => {});
      await settle(page);

      let screenshot: string | undefined;
      let screenshotPalette: PageSnapshot["screenshotPalette"] = [];
      if (opts.screenshots !== false) {
        const buf = await page.screenshot({ type: "png", fullPage: false, timeout: 10_000 }).catch(() => null);
        if (buf) {
          screenshot = buf.toString("base64");
          screenshotPalette = await paletteOf(context, screenshot).catch(() => []);
        }
      }

      // Scroll once so lazy sections render their styles, then collect from the top.
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2)).catch(() => {});
      await page.waitForTimeout(400);
      await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
      await page.waitForTimeout(150);

      const data = (await page.evaluate(COLLECTOR_SOURCE)) as Omit<
        PageSnapshot,
        "url" | "finalUrl" | "kind" | "manifest" | "screenshot" | "screenshotPalette"
      >;
      const manifestLink = data.headLinks.find((l) => l.rel.includes("manifest"));
      let manifest: PageSnapshot["manifest"] = null;
      if (manifestLink && kind === "home") {
        manifest = await context.request
          .get(manifestLink.href, { timeout: 5_000 })
          .then(async (r) => (r.ok() ? ((await r.json()) as PageSnapshot["manifest"]) : null))
          .catch(() => null);
        if (manifest?.icons) {
          manifest.icons = manifest.icons.map((i) => ({ ...i, src: new URL(i.src, manifestLink.href).href }));
        }
      }
      if (kind === "home") await enrichFromStylesheets(context, page, data);
      return { url, finalUrl: page.url(), kind, manifest, screenshot, screenshotPalette, ...data };
    } catch (err) {
      if (kind === "home") throw new Error(`Could not load ${url}: ${errMsg(err)}`, { cause: err });
      warnings.push(`${url}: ${errMsg(err)}`);
      throw err;
    } finally {
      await page.close().catch(() => {});
    }
  }

  async close(): Promise<void> {
    if (this.browser && this.ownsBrowser) await this.browser.close().catch(() => {});
    this.browser = null;
  }
}

/**
 * Stylesheets on another origin (CDNs) can't be read from inside the page. Fetch
 * them from Node, find root custom properties and @font-face rules, then ask the
 * page to resolve the variables so values reflect the live cascade.
 */
async function enrichFromStylesheets(
  context: BrowserContext,
  page: Page,
  data: Pick<PageSnapshot, "resources" | "cssVariables" | "fontFaces">,
) {
  const sheets = data.resources
    .filter((r) => r.type === "stylesheet" && !/fonts\.googleapis|use\.typekit|fonts\.bunny/.test(r.url))
    .slice(0, 10);
  const known = new Set(data.cssVariables.map((v) => v.name));
  const names = new Set<string>();
  await Promise.all(
    sheets.map(async ({ url }) => {
      const res = await context.request.get(url, { timeout: 6_000 }).catch(() => null);
      if (!res?.ok()) return;
      const css = (await res.text().catch(() => "")).slice(0, 3_000_000);
      for (const n of rootVariableNames(css)) if (!known.has(n)) names.add(n);
      const seen = new Set(data.fontFaces.map((f) => `${f.family}|${f.weight}|${f.style}`));
      for (const f of parseFontFaces(css, url)) {
        const k = `${f.family}|${f.weight}|${f.style}`;
        if (!seen.has(k)) {
          seen.add(k);
          data.fontFaces.push(f);
        }
      }
    }),
  );
  if (names.size) {
    const resolved = (await page
      .evaluate(`(${RESOLVE_VARS_SOURCE})(${JSON.stringify([...names].slice(0, 800))})`)
      .catch(() => [])) as PageSnapshot["cssVariables"];
    data.cssVariables.push(...resolved);
  }
}

async function settle(page: Page) {
  // Wait for layout to stop shifting (hero animations, font swaps), max ~1.5s.
  let last = -1;
  for (let i = 0; i < 6; i++) {
    const h = await page.evaluate(() => document.body?.scrollHeight ?? 0).catch(() => 0);
    if (h === last) break;
    last = h;
    await page.waitForTimeout(250);
  }
}

async function paletteOf(context: BrowserContext, pngBase64: string) {
  const blank = await context.newPage();
  try {
    return (await blank.evaluate(`(${PALETTE_SOURCE})("data:image/png;base64,${pngBase64}")`)) as {
      hex: string;
      share: number;
    }[];
  } finally {
    await blank.close().catch(() => {});
  }
}

function errMsg(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return m.split("\n")[0]!.slice(0, 200);
}
