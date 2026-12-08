/**
 * Color math. Everything here is pure and deterministic: parsing, WCAG contrast,
 * and OKLab distance for merging near-duplicate colors.
 */

export type RGB = { r: number; g: number; b: number };

export function toHex({ r, g, b }: RGB): string {
  const h = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function parseHex(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex.trim());
  if (!m) return null;
  let v = m[1]!.toLowerCase();
  if (v.length <= 4) v = [...v].map((c) => c + c).join("");
  return {
    r: parseInt(v.slice(0, 2), 16),
    g: parseInt(v.slice(2, 4), 16),
    b: parseInt(v.slice(4, 6), 16),
  };
}

/** Parse the color strings a browser's computed style can return: hex, rgb(a). */
export function parseCssColor(input: string): { rgb: RGB; alpha: number } | null {
  const s = input.trim().toLowerCase();
  if (s === "transparent" || s === "none" || s === "") return null;
  if (s.startsWith("#")) {
    const rgb = parseHex(s);
    if (!rgb) return null;
    const alpha = s.length === 9 ? parseInt(s.slice(7, 9), 16) / 255 : s.length === 5 ? parseInt(s[4]! + s[4]!, 16) / 255 : 1;
    return { rgb, alpha };
  }
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(s);
  if (!m) return null;
  let alpha = 1;
  if (m[4] !== undefined) alpha = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  return { rgb: { r: +m[1]!, g: +m[2]!, b: +m[3]! }, alpha };
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance({ r, g, b }: RGB): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2.x contrast ratio, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const ra = parseHex(a);
  const rb = parseHex(b);
  if (!ra || !rb) return 1;
  const la = luminance(ra);
  const lb = luminance(rb);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

export type Lab = { L: number; a: number; b: number };

/** sRGB -> OKLab (Björn Ottosson). Perceptually uniform, good for distances. */
export function toOklab({ r, g, b }: RGB): Lab {
  const lr = channelLinear(r);
  const lg = channelLinear(g);
  const lb = channelLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function channelLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** Euclidean distance in OKLab. ~0.02 is barely visible, ~0.08 is clearly different. */
export function deltaE(a: string, b: string): number {
  const ra = parseHex(a);
  const rb = parseHex(b);
  if (!ra || !rb) return Infinity;
  const la = toOklab(ra);
  const lb = toOklab(rb);
  return Math.hypot(la.L - lb.L, la.a - lb.a, la.b - lb.b);
}

/** OKLCh chroma: 0 for greys, ~0.1+ for clearly colorful. */
export function chroma(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const { a, b } = toOklab(rgb);
  return Math.hypot(a, b);
}

export function lightness(hex: string): number {
  const rgb = parseHex(hex);
  return rgb ? toOklab(rgb).L : 0;
}

export function isNeutral(hex: string): boolean {
  return chroma(hex) < 0.03;
}

/** Composite a translucent color over a background so we report what users see. */
export function flatten(fg: RGB, alpha: number, bg: RGB): RGB {
  return {
    r: fg.r * alpha + bg.r * (1 - alpha),
    g: fg.g * alpha + bg.g * (1 - alpha),
    b: fg.b * alpha + bg.b * (1 - alpha),
  };
}

export function wcag(foreground: string, background: string) {
  const ratio = contrastRatio(foreground, background);
  return { foreground, background, ratio, aa: ratio >= 4.5, aaLarge: ratio >= 3, aaa: ratio >= 7 };
}

/** OKLCh hue in degrees. */
export function hue(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const { a, b } = toOklab(rgb);
  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
}

/** Smallest angle between two hues, 0-180. */
export function hueDistance(a: string, b: string): number {
  const d = Math.abs(hue(a) - hue(b)) % 360;
  return d > 180 ? 360 - d : d;
}
