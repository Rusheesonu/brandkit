import type { ElementSample, FontFaceInfo, SiteSnapshot } from "../fetchers/types.js";
import type { Evidence, Font, Typography } from "../schema.js";

/**
 * Fonts come from computed styles (what is actually rendered), cross-checked against
 * @font-face rules and loaded font files to learn where each family is served from.
 */

const GENERIC = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-sans-serif", "ui-serif", "ui-monospace", "ui-rounded", "math", "emoji", "fangsong", "inherit", "initial"]);
const SYSTEM = /^(-apple-system|blinkmacsystemfont|system-ui|segoe ui|roboto|helvetica neue|helvetica|arial|sf pro( display| text)?|\.sfnstext|ubuntu|cantarell|noto sans|oxygen|apple color emoji|segoe ui emoji|times new roman|times|georgia|courier new|courier|menlo|monaco|consolas|sfmono-regular|sf mono|liberation mono|lucida grande|verdana|tahoma)$/i;
const MONO = /mono|code|courier|consol|menlo|monaco/i;
/** The OS's UI font or the browser's default: what renders when a site didn't choose. */
const UNCHOSEN = /^(-apple-system|blinkmacsystemfont|system-ui|segoe ui( variable( display| text)?)?|helvetica neue|helvetica|arial|times new roman|times|\.sfnstext)$/i;
/** Script and emoji faces sit in stacks to cover other alphabets; they are never the brand face. */
const LOCALE = /\b(arabic|hebrew|thai|devanagari|bengali|tamil|vietnamese|armenian|georgian|khmer|cjk|jp|kr|sc|tc|hk|emoji|symbols?)\b/i;

/** "__Inter_d65c78" (next/font) -> "Inter"; strips quotes and fallback aliases. */
export function cleanFamily(raw: string): string {
  let f = raw.trim().replace(/^['"]|['"]$/g, "").trim();
  const next = /^__(.+?)(_Fallback)?_[0-9a-f]{5,}$/i.exec(f);
  if (next) f = next[1]!.replace(/_/g, " ");
  return f;
}

export function parseStack(stack: string): string[] {
  return stack
    .split(",")
    .map(cleanFamily)
    .filter((f) => f && !/fallback$/i.test(f));
}

/** For comparing families across sources: "Söhne Var", "sohne-var" -> "sohne". */
export function familyKey(f: string): string {
  return cleanFamily(f)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\s_-]*(variable|var|vf|web|webfont|pro|text|display)$/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function primaryFamily(stack: string, declared: Set<string>): { family: string; unchosen: boolean } | null {
  const fams = parseStack(stack).filter((f) => !LOCALE.test(f));
  const named = fams.filter((f) => !GENERIC.has(f.toLowerCase()));
  // A stack that leads with the OS font renders the OS font, whatever is declared further down.
  if (named[0] && UNCHOSEN.test(named[0])) return { family: named[0], unchosen: true };
  if (!named.length && fams.some((f) => /^(system-ui|ui-sans-serif|sans-serif)$/i.test(f))) return { family: "system-ui", unchosen: true };
  // Otherwise the first family declared via @font-face, else the first named one.
  const family = named.find((f) => declared.has(familyKey(f))) ?? named[0] ?? fams[0];
  return family ? { family, unchosen: UNCHOSEN.test(family) } : null;
}

interface Tally {
  family: string;
  stack: string;
  weight: number;
  weights: Map<number, number>;
  evidence: Evidence[];
}

export function extractTypography(site: SiteSnapshot): Typography {
  const faces = site.pages.flatMap((p) => p.fontFaces);
  const declared = new Set(faces.map((f) => familyKey(f.family)));
  const resources = site.pages.flatMap((p) => p.resources);

  const byRole = { heading: new Map<string, Tally>(), display: new Map<string, Tally>(), body: new Map<string, Tally>(), mono: new Map<string, Tally>() };
  const allElements: { el: ElementSample; page: string; home: boolean }[] = site.pages.flatMap((p) =>
    p.elements.map((el) => ({ el, page: p.finalUrl, home: p.kind === "home" })),
  );

  const tally = (role: keyof typeof byRole, el: ElementSample, page: string, w: number) => {
    const picked = primaryFamily(el.fontFamily, declared);
    if (!picked) return;
    const { family } = picked;
    const key = familyKey(family);
    const t: Tally = byRole[role].get(key) ?? { family, stack: el.fontFamily, weight: 0, weights: new Map(), evidence: [] };
    // Unstyled or OS-font text still counts, but a font the site chose outranks it.
    t.weight += picked.unchosen ? w * 0.25 : w;
    t.weights.set(el.fontWeight, (t.weights.get(el.fontWeight) ?? 0) + w);
    if (t.evidence.length < 3 && !t.evidence.some((e) => e.selector === el.selector)) {
      t.evidence.push({ source: page, method: "computed-style", selector: el.selector, detail: `font-family: ${el.fontFamily.slice(0, 120)}` });
    }
    byRole[role].set(key, t);
  };

  for (const { el, page, home } of allElements) {
    const isMono = parseStack(el.fontFamily)[0]?.match(MONO) || /^(code|pre|kbd|samp)$/.test(el.tag);
    if (isMono) tally("mono", el, page, 1);
    if (el.kind === "heading") {
      if (el.level === 1 || el.fontSize >= 44) tally("display", el, page, el.aboveFold ? 3 : 1.5);
      // The heading face is what h1 and h2 are set in. Dozens of small h3 card titles
      // (often in the body face) shouldn't outvote it. The homepage sets the tone.
      const lvl = el.level === 1 ? 4 : el.level === 2 ? 2.5 : el.level === 3 ? 0.6 : 0.3;
      tally("heading", el, page, lvl * (home ? 1 : 0.5));
    } else if (isMono) {
      // Code samples are the mono font's job, not evidence about the body font.
    } else if (el.kind === "text") {
      tally("body", el, page, Math.min(4, 0.3 + el.text.length / 80));
    } else if (el.kind === "link" || el.kind === "button") {
      tally("body", el, page, 0.3);
    }
  }
  // Mono fonts often only appear in @font-face (code samples below the fold).
  for (const f of faces) {
    if (MONO.test(f.family) && !byRole.mono.has(familyKey(f.family))) {
      byRole.mono.set(familyKey(f.family), { family: f.family, stack: f.family, weight: 0.5, weights: new Map([[parseInt(f.weight, 10) || 400, 1]]), evidence: [{ source: f.stylesheet ?? site.pages[0]!.finalUrl, method: "stylesheet", detail: `@font-face ${f.family}` }] });
    }
  }

  const top = (m: Map<string, Tally>) => [...m.values()].sort((a, b) => b.weight - a.weight)[0];
  const fonts: Font[] = [];
  const total = (m: Map<string, Tally>) => [...m.values()].reduce((s, t) => s + t.weight, 0);
  const push = (role: Font["role"], t: Tally | undefined, m: Map<string, Tally>) => {
    if (!t) return;
    const share = t.weight / Math.max(total(m), 0.001);
    fonts.push({
      family: t.family,
      role,
      weights: [...t.weights.entries()].filter(([, w]) => w >= 0.3).map(([w]) => w).sort((a, b) => a - b),
      fallbacks: parseStack(t.stack).filter((f) => familyKey(f) !== familyKey(t.family)).slice(0, 4),
      source: sourceOf(t.family, faces, resources),
      confidence: Math.round(Math.min(0.97, 0.45 + share * 0.4 + (declared.has(familyKey(t.family)) ? 0.1 : 0)) * 100) / 100,
      evidence: t.evidence,
    });
  };

  const body = top(byRole.body);
  const heading = top(byRole.heading);
  const display = top(byRole.display);
  push("heading", heading, byRole.heading);
  push("body", body, byRole.body);
  if (display && heading && familyKey(display.family) !== familyKey(heading.family) && display.weight >= 2) push("display", display, byRole.display);
  const mono = top(byRole.mono);
  if (mono && ![body, heading].some((t) => t && familyKey(t.family) === familyKey(mono.family))) push("mono", mono, byRole.mono);

  return { fonts, ...scaleOf(allElements.map((x) => x.el), site.pages[0]!.elements) };
}

function sourceOf(family: string, faces: FontFaceInfo[], resources: { url: string; type: string }[]): Font["source"] {
  const key = familyKey(family);
  const googleCss = resources.find(
    (r) => /fonts\.googleapis\.com|fonts\.bunny\.net/.test(r.url) && decodeURIComponent(r.url).toLowerCase().replace(/[+\s]/g, "").includes(key),
  );
  if (googleCss) return { kind: "google-fonts", url: googleCss.url };
  const face = faces.find((f) => familyKey(f.family) === key);
  const file = face?.src[0];
  if (file) {
    if (/fonts\.gstatic\.com/.test(file)) return { kind: "google-fonts", url: file };
    if (/typekit\.net|use\.typekit|p\.typekit/.test(file)) return { kind: "adobe-fonts", url: file };
    return { kind: "self-hosted", url: file };
  }
  if (resources.some((r) => /use\.typekit\.net/.test(r.url))) {
    const tk = resources.find((r) => /use\.typekit\.net/.test(r.url))!;
    if (!face) return { kind: "adobe-fonts", url: tk.url };
  }
  if (SYSTEM.test(family.trim())) return { kind: "system" };
  if (face) return { kind: "self-hosted", url: face.stylesheet ?? undefined };
  return { kind: "unknown" };
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

function mode<T>(xs: T[]): T | null {
  const m = new Map<T, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function scaleOf(els: ElementSample[], homeEls: ElementSample[]): Omit<Typography, "fonts"> {
  const scale: Typography["scale"] = [];
  for (let level = 1; level <= 4; level++) {
    // The homepage sets the scale; subpages often reuse h1 for small labels.
    const onHome = homeEls.filter((e) => e.kind === "heading" && e.level === level);
    const hs = onHome.length ? onHome : els.filter((e) => e.kind === "heading" && e.level === level);
    const sizes = hs.map((h) => h.fontSize);
    const px = level === 1 ? Math.max(...sizes) : median(sizes);
    if (px && Number.isFinite(px)) scale.push({ px: Math.round(px), role: `h${level}`, sample: hs.find((h) => h.fontSize === px)?.text.slice(0, 60) });
  }
  const text = els.filter((e) => e.kind === "text" && e.text.length > 40);
  const bodyPx = mode(text.map((t) => Math.round(t.fontSize)));
  if (bodyPx) scale.push({ px: bodyPx, role: "body", sample: text.find((t) => Math.round(t.fontSize) === bodyPx)?.text.slice(0, 60) });
  const small = els.filter((e) => e.kind === "text" && bodyPx && e.fontSize < bodyPx - 1);
  const smallPx = mode(small.map((t) => Math.round(t.fontSize)));
  if (smallPx) scale.push({ px: smallPx, role: "small" });
  // Dedupe identical sizes, keep the most specific role.
  const seen = new Set<number>();
  const deduped = scale.sort((a, b) => b.px - a.px).filter((s) => (seen.has(s.px) ? false : (seen.add(s.px), true)));

  const bodyText = text.filter((t) => Math.round(t.fontSize) === bodyPx && t.lineHeight);
  const lh = median(bodyText.map((t) => t.lineHeight! / t.fontSize));
  const headings = els.filter((e) => e.kind === "heading" && (e.level ?? 9) <= 2);
  const buttons = els.filter((e) => e.kind === "button");
  const spacing = (xs: ElementSample[]) => {
    const v = mode(xs.map((x) => x.letterSpacing));
    return v && v !== "normal" && v !== "0px" ? v : v === "normal" || v === "0px" ? "normal" : null;
  };
  return {
    scale: deduped,
    lineHeight: lh ? Math.round(lh * 100) / 100 : null,
    letterSpacing: { heading: spacing(headings), body: spacing(text) },
    textTransform: { heading: mode(headings.map((h) => h.textTransform)), button: mode(buttons.map((b) => b.textTransform)) },
  };
}
