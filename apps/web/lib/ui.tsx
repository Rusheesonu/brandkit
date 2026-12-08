import { contrastRatio, lightness, REPO_SLUG, type BrandKit, type LogoAsset } from "@rushi98/brandkit/browser";

/** CI sets the URL of the repo it builds; locally it falls back to the project's home. */
export const REPO = process.env.NEXT_PUBLIC_REPO_URL || `https://github.com/${REPO_SLUG}`;

/** Black or white, whichever reads better on bg. */
export function ink(bg: string): string {
  return contrastRatio("#ffffff", bg) >= contrastRatio("#141414", bg) ? "#ffffff" : "#141414";
}

export function isDark(hex: string | null | undefined): boolean {
  return !!hex && lightness(hex) < 0.5;
}

/** Strip anything executable, defensively, even though the extractor already did. */
export function safeSvg(svg: string): string {
  return svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

export function Mark({ colors }: { colors?: string[] }) {
  const c = colors?.length ? colors : ["#141414", "#ff5a36", "#2f6bff", "#e8e5dc"];
  return (
    <span className="mark-glyph" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <i key={i} style={{ background: c[i % c.length] }} />
      ))}
    </span>
  );
}

export function LogoArt({ asset, kit, className, knockout }: { asset: LogoAsset | null; kit: BrandKit; className?: string; knockout?: boolean }) {
  // knockout: a logo drawn for light grounds, shown on a dark one, rendered solid white.
  const filter = knockout ? "brightness(0) invert(1)" : undefined;
  if (asset?.svg) return <span className={className} style={filter ? { display: "inline-flex", filter, maxWidth: "100%" } : { display: "contents" }} dangerouslySetInnerHTML={{ __html: safeSvg(asset.svg) }} />;
  const url = asset?.url ?? kit.logo.appleTouchIcon?.url ?? kit.logo.favicon?.url;
  if (url) return <img className={className} style={{ filter }} src={url} alt={`${kit.name} logo`} referrerPolicy="no-referrer" />;
  return <span className="fallback">{kit.name}</span>;
}

/** True when a logo made for light grounds would sit on a dark one. */
export function needsKnockout(asset: LogoAsset | null, ground: string): boolean {
  return !!asset && asset.variant !== "dark" && isDark(ground);
}

/** Background a logo should sit on: its own variant, else the brand's background. */
export function logoGround(kit: BrandKit, asset: LogoAsset | null): string {
  if (asset?.variant === "dark") return isDark(kit.colors.roles.background) ? kit.colors.roles.background! : "#141414";
  if (asset?.variant === "light") return isDark(kit.colors.roles.background) ? "#ffffff" : kit.colors.roles.background ?? "#ffffff";
  return kit.colors.roles.background ?? "#ffffff";
}

export const STATIC = process.env.NEXT_PUBLIC_STATIC === "1";
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Brand fonts load through our proxy (sites often check the referer). The static site has no
 * server, so it asks the brand's CDN directly; fonts whose CDN refuses that fall back to
 * system fonts. Font files are never copied into this site: most brand fonts are licensed.
 */
export function fontProxy(url: string, site: string) {
  if (STATIC) return url;
  return `/api/font?url=${encodeURIComponent(url)}&site=${encodeURIComponent(site)}`;
}

/** @font-face rules that load the brand's own fonts through the proxy. */
export function brandFontCss(kit: BrandKit): string {
  return kit.typography.fonts
    .filter((f) => f.source.url && /\.(woff2?|ttf|otf)(\?|$)/i.test(f.source.url))
    .map((f) => `@font-face{font-family:"bk-${f.role}";src:url("${fontProxy(f.source.url!, kit.url)}");font-weight:100 900;font-display:swap}`)
    .join("\n");
}

export function fontStack(kit: BrandKit, role: "heading" | "body" | "mono" | "display"): string {
  const f = kit.typography.fonts.find((x) => x.role === role) ?? (role !== "body" ? kit.typography.fonts.find((x) => x.role === "body") : undefined);
  if (!f) return "var(--font-sans)";
  const fallbacks = f.fallbacks.map((x) => `"${x}"`).join(", ");
  return `"bk-${f.role}", "${f.family}"${fallbacks ? `, ${fallbacks}` : ""}, var(--font-sans)`;
}

/** "sohne-var" -> "Sohne" for display; keeps proper names untouched. */
export function displayFamily(family: string): string {
  const f = family.replace(/[-_ ]?(variable|var|vf|webfont|web)$/i, "");
  return f === f.toLowerCase() ? f.replace(/(^|[-_ ])([a-z])/g, (_m, sep: string, c: string) => (sep ? " " : "") + c.toUpperCase()) : f;
}
