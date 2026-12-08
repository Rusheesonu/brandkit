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

const clamp255 = (x: number) => Math.max(0, Math.min(255, Math.round(x)));
const unit = (v: string, scale = 1) => (v.endsWith("%") ? parseFloat(v) / 100 : parseFloat(v) / scale);

function hslToRgb(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return { r: clamp255(f(0) * 255), g: clamp255(f(8) * 255), b: clamp255(f(4) * 255) };
}

function oklchToRgb(L: number, C: number, h: number): RGB {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const gamma = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(x, 0) ** (1 / 2.4) - 0.055) * 255;
  return {
    r: clamp255(gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    g: clamp255(gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    b: clamp255(gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  };
}

/**
 * Colors as design-token files write them, converted without a browser: hex, rgb(),
 * hsl(), oklch(), and the bare channel lists design systems store in variables
 * ("222 47% 11%" for hsl, "83 58 253" for rgb). Returns lowercase #rrggbb, or null.
 */
export function parseTokenColor(input: string): string | null {
  const s = input.trim().toLowerCase().replace(/\s*!important$/, "");
  const css = parseCssColor(s);
  if (css) return css.alpha < 0.95 ? null : toHex(css.rgb); // translucent tokens are overlays, not brand colors
  const fn = /^(hsla?|oklch)\(\s*([^)]+)\)$/.exec(s);
  const parts = (fn ? fn[2]! : s).split(/[\s,/]+/).filter(Boolean);
  const kind = fn ? fn[1]!.replace("hsla", "hsl") : parts.length >= 3 && parts[1]!.endsWith("%") && parts[2]!.endsWith("%") ? "hsl" : /^\d{1,3} \d{1,3} \d{1,3}$/.test(s) ? "rgb" : null;
  if (!kind || parts.length < 3 || parts.slice(0, 3).some((p) => !/^-?[\d.]+(%|deg)?$/.test(p))) return null;
  const [p0, p1, p2] = parts as [string, string, string];
  if (kind === "rgb") return toHex({ r: clamp255(+p0), g: clamp255(+p1), b: clamp255(+p2) });
  if (kind === "hsl") return toHex(hslToRgb(parseFloat(p0), unit(p1, 100), unit(p2, 100)));
  return toHex(oklchToRgb(unit(p0), p1.endsWith("%") ? (parseFloat(p1) / 100) * 0.4 : parseFloat(p1), parseFloat(p2)));
}
