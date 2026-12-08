import { COLLECTOR_SOURCE } from "./collector.js";
import { pickPages } from "./playwright.js";
import type { FetchOptions, Fetcher, PageKind, PageSnapshot, SiteSnapshot } from "./types.js";
import { domainOf, normalizeUrl } from "../url.js";

/**
 * Firecrawl adapter. Firecrawl renders the page in its own browser fleet (proxies,
 * anti-bot handling) and runs the same collector script there via an
 * executeJavascript action, so extraction behaves exactly like the Playwright path.
 *
 * Requires `npm i @mendable/firecrawl-js` and FIRECRAWL_API_KEY.
 * Differences: the screenshot palette is not computed (no in-browser canvas pass over
 * the screenshot), and cross-origin stylesheets are not re-fetched, so CSS variables
 * from CDN-hosted CSS may be missing.
 */
export class FirecrawlFetcher implements Fetcher {
  readonly name = "firecrawl";
  constructor(private apiKey: string | undefined = process.env.FIRECRAWL_API_KEY) {
    if (!this.apiKey) throw new Error("FirecrawlFetcher needs FIRECRAWL_API_KEY");
  }

  async fetch(input: string, opts: FetchOptions = {}): Promise<SiteSnapshot> {
    const url = normalizeUrl(input);
    // Optional dependency: only loaded when this fetcher is used.
    const mod = (await import("@mendable/firecrawl-js")) as unknown as { default: new (o: { apiKey: string }) => FirecrawlLike };
    const client = new mod.default({ apiKey: this.apiKey! });
    const warnings: string[] = [];

    const home = await this.scrapeOne(client, url, "home", opts.screenshots !== false, opts.timeoutMs);
    const pages: PageSnapshot[] = [home];
    const extra = pickPages(home.internalLinks, home.finalUrl, (opts.maxPages ?? 4) - 1);
    const results = await Promise.allSettled(extra.map((p) => this.scrapeOne(client, p.url, p.kind, false, opts.timeoutMs)));
    results.forEach((r, i) => {
      if (r.status === "fulfilled") pages.push(r.value);
      else warnings.push(`Skipped ${extra[i]!.url}: ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`);
    });
    return { inputUrl: input, domain: domainOf(home.finalUrl), fetcher: this.name, pages, warnings };
  }

  private async scrapeOne(client: FirecrawlLike, url: string, kind: PageKind, screenshot: boolean, timeoutMs = 45_000): Promise<PageSnapshot> {
    const doc = await client.scrape(url, {
      formats: screenshot ? [{ type: "screenshot", viewport: { width: 1440, height: 900 } }] : [],
      actions: [
        { type: "wait", milliseconds: 1500 },
        { type: "executeJavascript", script: `return ${COLLECTOR_SOURCE.trim()};` },
      ],
      timeout: timeoutMs,
    });
    const ret = doc.actions?.javascriptReturns?.[0]?.value;
    const data = (typeof ret === "string" ? JSON.parse(ret) : ret) as Omit<PageSnapshot, "url" | "finalUrl" | "kind" | "manifest" | "screenshotPalette"> | undefined;
    if (!data?.elements) throw new Error("Firecrawl did not return collector output");
    let shot: string | undefined;
    if (doc.screenshot) {
      const res = await fetch(doc.screenshot).catch(() => null);
      if (res?.ok) shot = Buffer.from(await res.arrayBuffer()).toString("base64");
    }
    const finalUrl = (doc.metadata?.sourceURL as string | undefined) ?? (doc.metadata?.url as string | undefined) ?? url;
    return { url, finalUrl, kind, manifest: null, screenshotPalette: [], screenshot: shot, ...data };
  }
}

interface FirecrawlLike {
  scrape(
    url: string,
    opts: Record<string, unknown>,
  ): Promise<{ screenshot?: string; metadata?: Record<string, unknown>; actions?: { javascriptReturns?: { type: string; value: unknown }[] } }>;
}
