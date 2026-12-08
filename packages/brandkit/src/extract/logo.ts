import { lightness } from "../color.js";
import type { HeadLink, LogoCandidate, PageSnapshot, SiteSnapshot } from "../fetchers/types.js";
import type { Logo, LogoAsset } from "../schema.js";

/**
 * The logo is the candidate that best matches how sites conventionally place one:
 * top-left, inside the header, linking home, named "logo" or the brand. Scores are
 * additive and explainable; the winner's evidence says why it won.
 */

const ICONISH = /\b(icon|chevron|arrow|caret|menu|hamburger|search|close|burger|dropdown|toggle|globe|language|locale|user|account|cart|bag|github|twitter|linkedin|youtube|facebook|instagram|discord|play|star|check)\b/;

export function scoreCandidate(c: LogoCandidate, brand: string): number {
  const hint = `${c.hint} ${c.alt} ${c.src ?? ""}`.toLowerCase();
  let s = 0;
  if (c.linksHome) s += 4;
  if (c.inHeader) s += 2;
  if (c.top < 160) s += 2;
  if (/logo|wordmark|logotype|brand/.test(hint)) s += 3;
  if (brand && hint.includes(brand)) s += 2;
  if (c.type === "svg") s += 1;
  if (c.left < 420) s += 1;
  const aspect = c.height ? c.width / c.height : 0;
  if (c.width >= 40 && c.width <= 320 && aspect >= 1) s += 1;
  if (c.width < 16 || c.height < 10) s -= 3;
  if (ICONISH.test(hint) && !/logo/.test(hint)) s -= 5;
  if (c.top > 1500) s -= 3;
  if (/partner|customer|client|trusted|logos?-(grid|wall|cloud|marquee)|case-stud/.test(hint)) s -= 6;
  if (c.hidden) s -= 1.5;
  return s;
}

export function extractLogo(site: SiteSnapshot): Logo {
  const home = site.pages[0]!;
  const brand = brandWord(site.domain);
  const ranked = home.logoCandidates
    .map((c) => ({ c, s: scoreCandidate(c, brand) }))
    .filter(({ c }) => c.svg || c.src)
    .sort((a, b) => b.s - a.s);

  const best = ranked[0] && ranked[0].s >= 3 ? ranked[0] : null;
  const primary = best ? toAsset(best.c, home, best.s) : null;

  const variants: LogoAsset[] = [];
  if (best) {
    // Same logo rendered for the other theme: hidden siblings, <picture> dark sources,
    // or a second strong header candidate with different ink.
    if (best.c.srcDark) {
      variants.push({ ...toAsset(best.c, home, best.s), url: best.c.srcDark, svg: undefined, format: formatOf(best.c.srcDark), variant: "dark", confidence: 0.8 });
    }
    for (const { c, s } of ranked.slice(1, 8)) {
      if (s < best.s - 4 || variants.length >= 3) continue;
      const asset = toAsset(c, home, s);
      const sameSize = Math.abs(c.width - best.c.width) < 24 || c.hidden;
      if (sameSize && asset.variant !== primary!.variant && asset.variant !== "unknown") variants.push(asset);
      else if (c.linksHome && asset.kind !== primary!.kind && (asset.kind === "symbol" || asset.kind === "wordmark")) variants.push(asset);
    }
  }

  return {
    primary,
    variants: dedupeAssets(variants, primary),
    favicon: favicon(home),
    appleTouchIcon: appleTouch(home),
    ogImage: ogImage(home),
  };
}

function brandWord(domain: string): string {
  return domain.split(".")[0]!.toLowerCase();
}

function toAsset(c: LogoCandidate, page: PageSnapshot, score: number): LogoAsset {
  const aspect = c.height ? c.width / c.height : 1;
  const kind: LogoAsset["kind"] = aspect >= 2.2 ? "wordmark" : aspect <= 1.35 && aspect >= 0.75 ? "symbol" : "logo";
  const svg = c.svg ? bakeFill(sanitizeSvg(c.svg), c.fillColors) : undefined;
  const reasons = [
    c.linksHome && "links to the homepage",
    c.inHeader && "sits in the header",
    /logo/.test(c.hint + c.alt) && "is named logo",
    c.top < 160 && `is ${c.top}px from the top`,
  ].filter(Boolean);
  return {
    kind,
    url: c.src,
    format: c.svg ? "svg" : formatOf(c.src),
    svg,
    width: c.width || null,
    height: c.height || null,
    variant: variantOf(c),
    confidence: Math.round(Math.max(0.2, Math.min(0.97, 0.3 + score * 0.055)) * 100) / 100,
    evidence: [{ source: page.finalUrl, method: "html", selector: c.selector, detail: reasons.length ? `Chosen because it ${reasons.join(", ")}` : undefined }],
  };
}

/** light = designed for light backgrounds (dark ink); dark = for dark backgrounds. */
function variantOf(c: LogoCandidate): LogoAsset["variant"] {
  if (c.fillColors.length) {
    const avg = c.fillColors.reduce((s, h) => s + lightness(h), 0) / c.fillColors.length;
    if (avg > 0.85) return "dark";
    if (avg < 0.6) return "light";
  }
  // The file's own name beats class names on wrappers (Slack: a "--white" link around "logo-black.png").
  const DARK = /(^|[-_ ])(white|light-?text|inverse|reversed|on-?dark|negative)([-_ .]|$)|dark-?mode|for-dark/;
  const LIGHT = /(^|[-_ ])(black|dark-?text|on-?light|positive)([-_ .]|$)/;
  const file = (c.src ?? "").split(/[?#]/)[0]!.split("/").pop()!.toLowerCase();
  if (DARK.test(file)) return "dark";
  if (LIGHT.test(file)) return "light";
  if (DARK.test(c.hint)) return "dark";
  if (LIGHT.test(c.hint)) return "light";
  const bgL = lightness(c.effectiveBackground);
  if (!c.hidden) return bgL < 0.45 ? "dark" : "light";
  return "unknown";
}

export function formatOf(url: string | null | undefined): LogoAsset["format"] {
  if (!url) return "unknown";
  if (url.startsWith("data:image/svg")) return "svg";
  const ext = /\.(svg|png|jpe?g|webp|ico|gif|avif)(\?|#|$)/i.exec(url)?.[1]?.toLowerCase();
  if (!ext) return "unknown";
  return (ext === "jpeg" ? "jpg" : ext) as LogoAsset["format"];
}

/**
 * SVGs that get their color from the page's CSS render black once they leave the page.
 * If the markup declares no fill of its own, bake in the computed one at the root.
 */
export function bakeFill(svg: string, fills: string[]): string {
  if (!fills.length || /\sfill\s*=|fill\s*:/i.test(svg)) return svg;
  return svg.replace(/<svg\b/i, `<svg fill="${fills[0]}"`);
}

/** Strip anything executable from SVG markup before we hand it to other tools. */
export function sanitizeSvg(svg: string): string {
  return svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|xlink:href)\s*=\s*("|')\s*javascript:[^"']*\2/gi, "")
    .replace(/\s(class|data-[\w-]+|style)="[^"]{400,}"/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function asset(kind: LogoAsset["kind"], link: { href: string; sizes?: string | null }, page: PageSnapshot, detail: string, conf = 0.95): LogoAsset {
  const size = /^(\d+)x(\d+)$/i.exec(link.sizes ?? "");
  return {
    kind,
    url: link.href,
    format: formatOf(link.href),
    width: size ? +size[1]! : null,
    height: size ? +size[2]! : null,
    variant: "unknown",
    confidence: conf,
    evidence: [{ source: page.finalUrl, method: kind === "manifest-icon" ? "manifest" : "meta-tag", detail }],
  };
}

function sizeOf(l: HeadLink): number {
  if (l.sizes === "any") return 10_000;
  return Math.max(0, ...(l.sizes ?? "").split(/\s+/).map((s) => parseInt(s, 10) || 0));
}

function favicon(page: PageSnapshot): LogoAsset | null {
  const icons = page.headLinks.filter((l) => /(^|\s)icon(\s|$)/.test(l.rel) && !l.media?.includes("dark"));
  const svg = icons.find((l) => formatOf(l.href) === "svg" || l.type === "image/svg+xml");
  const best = svg ?? icons.sort((a, b) => sizeOf(b) - sizeOf(a))[0];
  if (best) return asset("favicon", best, page, `<link rel="${best.rel}">`);
  return asset("favicon", { href: new URL("/favicon.ico", page.finalUrl).href }, page, "conventional /favicon.ico (not declared)", 0.5);
}

function appleTouch(page: PageSnapshot): LogoAsset | null {
  const l = page.headLinks.filter((x) => x.rel.includes("apple-touch-icon")).sort((a, b) => sizeOf(b) - sizeOf(a))[0];
  if (l) return asset("apple-touch-icon", l, page, `<link rel="${l.rel}">`);
  const icon = page.manifest?.icons?.filter((i) => i.purpose !== "monochrome").sort((a, b) => (parseInt(b.sizes ?? "0", 10) || 0) - (parseInt(a.sizes ?? "0", 10) || 0))[0];
  return icon ? asset("manifest-icon", { href: icon.src, sizes: icon.sizes ?? null }, page, "web app manifest icon", 0.85) : null;
}

function ogImage(page: PageSnapshot): LogoAsset | null {
  const url = page.meta["og:image"] ?? page.meta["twitter:image"];
  if (!url) return null;
  let href: string;
  try {
    href = new URL(url, page.finalUrl).href;
  } catch {
    return null;
  }
  const w = parseInt(page.meta["og:image:width"] ?? "", 10);
  const h = parseInt(page.meta["og:image:height"] ?? "", 10);
  return { ...asset("og-image", { href }, page, page.meta["og:image"] ? "og:image meta" : "twitter:image meta"), width: w || null, height: h || null };
}

function dedupeAssets(xs: LogoAsset[], primary: LogoAsset | null): LogoAsset[] {
  const seen = new Set<string>([primary?.url ?? "", primary?.svg ?? ""]);
  return xs.filter((x) => {
    const k = x.url ?? x.svg ?? "";
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
