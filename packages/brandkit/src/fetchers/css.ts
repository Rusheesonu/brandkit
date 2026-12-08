import type { FontFaceInfo } from "./types.js";

/**
 * Minimal CSS text scanning for the two things we need from stylesheets the page
 * cannot read (cross-origin CDNs): custom properties declared on root-ish
 * selectors, and @font-face rules. Not a CSS parser; good enough and dependency-free.
 */

const ROOT_SELECTOR = /(^|,)\s*(:root|html|body|:host|\[data-theme[^\]]*\]|\.light|\.theme-light)\s*(?=,|$)/;

function stripComments(css: string) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

export function rootVariableNames(css: string): string[] {
  const names = new Set<string>();
  const text = stripComments(css);
  const re = /([^{}@;]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const selector = m[1]!.trim();
    if (!ROOT_SELECTOR.test(selector)) continue;
    for (const d of m[2]!.matchAll(/(--[\w-]+)\s*:/g)) names.add(d[1]!);
  }
  return [...names];
}

export function fontFaces(css: string, baseUrl: string): FontFaceInfo[] {
  const out: FontFaceInfo[] = [];
  for (const m of stripComments(css).matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const body = m[1]!;
    const get = (prop: string) => new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, "i").exec(body)?.[1]?.trim();
    const family = get("font-family")?.replace(/^['"]|['"]$/g, "").trim();
    if (!family) continue;
    const src: string[] = [];
    for (const u of (get("src") ?? "").matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
      try {
        src.push(new URL(u[1]!, baseUrl).href);
      } catch {
        /* ignore malformed */
      }
    }
    out.push({ family, weight: get("font-weight") ?? "400", style: get("font-style") ?? "normal", src: src.slice(0, 3), stylesheet: baseUrl });
  }
  return out;
}

/** Runs in the page: resolves custom property names to values and hex colors. */
export const RESOLVE_VARS_SOURCE = String.raw`
(names) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  function norm(value) {
    try {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#010203';
      const before = ctx.fillStyle;
      ctx.fillStyle = value;
      if (ctx.fillStyle === before) return null;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      if (d[3] < 128) return null;
      return '#' + [d[0], d[1], d[2]].map((n) => n.toString(16).padStart(2, '0')).join('');
    } catch (e) { return null; }
  }
  const root = getComputedStyle(document.documentElement);
  const body = getComputedStyle(document.body);
  const out = [];
  for (const name of names) {
    const value = (root.getPropertyValue(name) || body.getPropertyValue(name)).trim();
    if (!value || value.length > 120) continue;
    let hex = null;
    if (/^(#|rgb|hsl|oklch|oklab|lab|lch|color\(|hwb)/i.test(value) || /^[a-z]+$/i.test(value)) hex = norm(value);
    else if (/^\d+(\.\d+)?%?\s+\d+(\.\d+)?%?\s+\d+(\.\d+)?%?$/.test(value)) hex = value.includes('%') ? norm('hsl(' + value + ')') : norm('rgb(' + value + ')');
    out.push({ name, value, hex });
  }
  return out;
}
`;
