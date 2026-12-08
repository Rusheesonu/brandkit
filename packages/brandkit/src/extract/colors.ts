import { chroma, deltaE, flatten, hueDistance, isNeutral, lightness, parseHex, toHex, wcag } from "../color.js";
import type { ElementSample, PageSnapshot, SiteSnapshot } from "../fetchers/types.js";
import type { Color, ColorRole, Colors, Evidence } from "../schema.js";

/**
 * Colors are found by voting. Every place a color shows up (a button background, a
 * link, a CSS variable called --brand, the theme-color meta tag, the logo's fill,
 * the screenshot) casts a weighted vote with evidence attached. Near-identical
 * colors are merged in OKLab, then roles are assigned by where the votes came from:
 * a chromatic color that fills buttons and links is the primary, the biggest
 * background is the background, and so on.
 */

type Signal =
  | "button-bg"
  | "button-text"
  | "button-border"
  | "link"
  | "heading"
  | "text"
  | "section-bg"
  | "card-bg"
  | "header-bg"
  | "badge"
  | "border"
  | "gradient"
  | "css-var-brand"
  | "css-var"
  | "theme-color"
  | "logo"
  | "logo-palette"
  | "screenshot";

interface Vote {
  hex: string;
  weight: number;
  signal: Signal;
  page: string;
  evidence: Evidence;
}

/** Browser defaults for unstyled links; they say nothing about the brand. */
const UA_DEFAULTS = new Set(["#0000ee", "#551a8b", "#0000ff", "#ee0000"]);

/** Variables named for a purpose other than brand: syntax themes, charts, status colors. */
const NOT_BRAND_VAR = /console|syntax|code|highlight|chart|status|error|warning|danger|success|info|alert|destructive|diff|terminal|shiki|prism|hljs/i;
/** "primary" often means hierarchy (--text-primary), not brand. */
const HIERARCHY = /(text|fg|foreground|bg|background|border|line|surface|overlay|shadow|icon|label|content)[-_]?(primary|secondary)|(primary|secondary)[-_]?(text|fg|foreground|bg|background|border|line|surface)/i;

/** How strongly a variable's name claims a brand color. 0 = not at all. */
export function brandVarWeight(name: string): number {
  const n = name.replace(/^--/, "");
  if (NOT_BRAND_VAR.test(n) || /hover|active|focus|pressed|tint|disabled|muted|subtle|faded/i.test(n)) return 0;
  if (/(^|[-_])brand([-_]|$)|brand(color|primary)/i.test(n)) return 6;
  if (/(^|[-_])(primary|cta|action)([-_]|$)/i.test(n) && !HIERARCHY.test(n)) return 4;
  if (/(^|[-_])accent([-_]|$)/i.test(n)) return 3;
  return 0;
}

const SCALE_SUFFIX = /-(\d{2,3})A?$/;

export function extractColors(site: SiteSnapshot): Colors {
  const votes: Vote[] = [];
  for (const page of site.pages) votes.push(...pageVotes(page, page.kind === "home" ? 1 : 0.5));

  const clusters = cluster(votes);
  const home = site.pages[0]!;
  const roles = assignRoles(clusters, home);

  const roleOf = new Map<string, ColorRole>();
  for (const [role, hex] of Object.entries(roles)) if (hex && !roleOf.has(hex)) roleOf.set(hex, role as ColorRole);

  const palette: Color[] = clusters
    .filter((c) => c.score >= 1 || roleOf.has(c.hex))
    .slice(0, 14)
    .map((c) => ({
      hex: c.hex,
      role: roleOf.get(c.hex) ?? (isNeutral(c.hex) ? "other" : "other"),
      name: c.varName,
      score: round(c.score),
      usage: usageOf(c),
      confidence: confidenceOf(c, roleOf.get(c.hex)),
      evidence: topEvidence(c),
    }))
    .sort((a, b) => rolePriority(a.role) - rolePriority(b.role) || b.score - a.score);

  const contrast = [];
  const pairs: [string | null, string | null][] = [
    [roles.text, roles.background],
    [roles.muted, roles.background],
    [roles.primary, roles.background],
    [roles.background, roles.primary],
    [roles.text, roles.surface],
    [roles.accent, roles.background],
  ];
  const seenPair = new Set<string>();
  for (const [fg, bg] of pairs) {
    if (!fg || !bg || fg === bg || seenPair.has(fg + bg)) continue;
    seenPair.add(fg + bg);
    contrast.push(wcag(fg, bg));
  }
  // Text on a primary-colored button: pick whichever of white/text actually passes better.
  if (roles.primary) {
    const best = ["#ffffff", roles.text ?? "#000000"]
      .map((fg) => wcag(fg, roles.primary!))
      .sort((a, b) => b.ratio - a.ratio)[0]!;
    if (!seenPair.has(best.foreground + best.background)) contrast.push(best);
  }

  const cssVariables = dedupeBy(
    site.pages.flatMap((p) => p.cssVariables.filter((v) => v.hex).map((v) => ({ name: v.name, value: v.hex! }))),
    (v) => v.name,
  ).slice(0, 120);

  return { roles, palette, contrast, cssVariables };
}

// ---------------------------------------------------------------------------
// Votes

function pageVotes(page: PageSnapshot, pageWeight: number): Vote[] {
  const votes: Vote[] = [];
  const src = page.finalUrl;
  const add = (hex: string | null | undefined, weight: number, signal: Signal, evidence: Omit<Evidence, "source">) => {
    if (!hex || !parseHex(hex) || UA_DEFAULTS.has(hex.toLowerCase())) return;
    votes.push({ hex: hex.toLowerCase(), weight: weight * pageWeight, signal, page: src, evidence: { source: src, ...evidence } });
  };
  const solid = (el: ElementSample, c: ElementSample["color"]) => {
    if (!c) return null;
    if (c.alpha >= 0.95) return c.hex;
    if (c.alpha < 0.15) return null;
    const fg = parseHex(c.hex)!;
    const bg = parseHex(el.effectiveBackground) ?? { r: 255, g: 255, b: 255 };
    return toHex(flatten(fg, c.alpha, bg));
  };

  // Selectors are truncated to their last few steps, so locate the footer by position too.
  const footerTop = Math.min(...page.elements.filter((e) => e.kind === "footer").map((e) => e.top));
  for (const el of page.elements) {
    const fold = el.aboveFold ? 1.6 : 1;
    const ev = (detail: string): Omit<Evidence, "source"> => ({ method: "computed-style", selector: el.selector, detail });
    const bg = solid(el, el.backgroundColor);
    const fg = solid(el, el.color);
    switch (el.kind) {
      case "button": {
        // effectiveBackground starts at the element itself (right for its label's contrast),
        // so it can't tell a filled button from a bare one. A visible fill (translucent ones
        // are already flattened by solid()) that isn't the page canvas is a filled button.
        const filled = !!bg && bg !== page.rootBackground.toLowerCase();
        if (filled) {
          add(bg, 10 * fold, "button-bg", ev(`background-color of button "${el.text.slice(0, 40)}"`));
          add(fg, 1.5 * fold, "button-text", ev(`color of button "${el.text.slice(0, 40)}"`));
        } else {
          add(fg, 3 * fold, "button-text", ev(`color of button "${el.text.slice(0, 40)}"`));
          if (el.borderColor) add(solid(el, el.borderColor), 3 * fold, "button-border", ev("border-color of outline button"));
        }
        break;
      }
      case "link":
        // A footer repeats dozens of links in one muted color; they aren't calls to action.
        add(fg, (/footer/i.test(el.selector) || el.top >= footerTop ? 0.5 : 2) * fold, "link", ev(`color of link "${el.text.slice(0, 40)}"`));
        break;
      case "heading":
        add(fg, (el.level === 1 ? 5 : el.level === 2 ? 3 : 1.5) * fold, "heading", ev(`color of h${el.level}`));
        break;
      case "text":
        add(fg, Math.min(3, 0.5 + el.text.length / 120) * fold, "text", ev("text color"));
        break;
      case "badge":
        add(bg, 2 * fold, "badge", ev("badge background"));
        add(fg, 1.5 * fold, "badge", ev("badge text"));
        break;
      case "header":
      case "nav":
        add(bg, 4 * fold, "header-bg", ev(`${el.kind} background`));
        break;
      case "section":
      case "footer":
        add(bg, Math.min(12, (el.area / (1440 * 900)) * 8) * fold, "section-bg", ev(`${el.kind} background`));
        break;
      case "card":
        add(bg, Math.min(4, (el.area / (1440 * 900)) * 12 + 0.5) * fold, "card-bg", ev("card background"));
        if (el.borderColor) add(solid(el, el.borderColor), 0.8, "border", ev("card border"));
        break;
      case "input":
        if (el.borderColor) add(solid(el, el.borderColor), 1, "border", ev("input border"));
        break;
    }
    if (el.backgroundImage?.includes("gradient")) {
      for (const m of el.backgroundImage.matchAll(/rgba?\([^)]+\)/g)) {
        const c = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?/.exec(m[0]);
        if (!c || (c[4] !== undefined && +c[4] < 0.5)) continue;
        add(toHex({ r: +c[1]!, g: +c[2]!, b: +c[3]! }), 1.5 * fold, "gradient", ev("background gradient stop"));
      }
    }
  }

  // The page canvas itself.
  add(page.rootBackground, 30, "section-bg", { method: "computed-style", selector: "body", detail: "page background" });

  for (const v of page.cssVariables) {
    if (!v.hex) continue;
    // A variable named for the logo (--palette-logo-brand) is as good as the logo's ink.
    if (/(^|[-_])logo([-_]|$)/i.test(v.name) && chroma(v.hex) >= 0.045) {
      add(v.hex, 10, "logo", { method: "css-variable", detail: `${v.name}: ${v.value}` });
      continue;
    }
    const bw = brandVarWeight(v.name);
    const brand = bw > 0;
    // Scale steps like --brand-500 are definitions, not usage; plain brand names vote.
    const w = brand ? (SCALE_SUFFIX.test(v.name) ? 1 : bw) : 0.15;
    add(v.hex, w, brand ? "css-var-brand" : "css-var", { method: "css-variable", detail: `${v.name}: ${v.value}` });
  }

  const theme = page.meta["theme-color"] ?? page.manifest?.theme_color;
  if (theme) {
    const hex = parseHex(theme);
    if (hex) add(toHex(hex), 4, "theme-color", { method: "meta-tag", detail: `theme-color ${theme}` });
  }
  const tile = page.meta["msapplication-tilecolor"];
  if (tile && parseHex(tile)) add(toHex(parseHex(tile)!), 2, "theme-color", { method: "meta-tag", detail: `msapplication-TileColor ${tile}` });

  // A one-color logo's ink is the brand color. A multi-color logo (Figma, Google) is a palette.
  const logo = page.logoCandidates.find((l) => l.linksHome && l.type === "svg" && !l.hidden) ?? null;
  const inks = (logo?.fillColors ?? []).filter((f) => chroma(f) >= 0.045);
  for (const fill of logo?.fillColors ?? []) {
    const w = chroma(fill) < 0.045 ? 3 : inks.length === 1 ? 12 : inks.length === 2 ? 6 : 1.5;
    add(fill, w, inks.length > 2 && chroma(fill) >= 0.045 ? "logo-palette" : "logo", { method: "html", selector: logo!.selector, detail: inks.length > 2 ? "multi-color logo fill" : "logo fill" });
  }

  for (const p of page.screenshotPalette.slice(0, 16)) {
    if (p.share < 0.004) continue;
    add(p.hex, Math.min(20, p.share * 40), "screenshot", { method: "screenshot", detail: `${(p.share * 100).toFixed(1)}% of first viewport` });
  }
  return votes;
}

// ---------------------------------------------------------------------------
// Clustering

interface Cluster {
  hex: string;
  score: number;
  signals: Map<Signal, number>;
  pages: Set<string>;
  votes: Vote[];
  varName?: string;
}

const MERGE_DISTANCE = 0.035;

function cluster(votes: Vote[]): Cluster[] {
  // Exact hex first, then greedy merge from the heaviest down.
  const byHex = new Map<string, Vote[]>();
  for (const v of votes) byHex.set(v.hex, [...(byHex.get(v.hex) ?? []), v]);
  const exact = [...byHex.entries()]
    .map(([hex, vs]) => ({ hex, vs, w: sumBy(vs, (v) => v.weight) + sumBy(vs, (v) => (v.signal === "screenshot" ? 0 : 0.01)) }))
    .sort((a, b) => b.w - a.w);

  const out: Cluster[] = [];
  for (const { hex, vs } of exact) {
    // Screenshot pixels are anti-aliased and compressed: let them merge more loosely.
    const onlyScreenshot = vs.every((v) => v.signal === "screenshot");
    const tol = onlyScreenshot ? MERGE_DISTANCE * 1.6 : MERGE_DISTANCE;
    // Neutrals are where surfaces live (#ffffff vs #f6f9fc): merge them only when nearly identical.
    const near = (c: Cluster) => (isNeutral(c.hex) && isNeutral(hex) && !onlyScreenshot ? 0.012 : tol);
    const target = out.find((c) => deltaE(c.hex, hex) < near(c));
    if (target) {
      target.votes.push(...vs);
    } else {
      out.push({ hex, score: 0, signals: new Map(), pages: new Set(), votes: [...vs] });
    }
  }
  for (const c of out) {
    for (const v of c.votes) {
      c.score += v.weight;
      c.signals.set(v.signal, (c.signals.get(v.signal) ?? 0) + v.weight);
      c.pages.add(v.page);
    }
    // Representative hex: the exact color with the most non-screenshot weight
    // (screenshot pixels are averages; computed styles are the truth).
    const tally = new Map<string, number>();
    for (const v of c.votes) tally.set(v.hex, (tally.get(v.hex) ?? 0) + (v.signal === "screenshot" ? v.weight * 0.1 : v.weight));
    c.hex = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    const brandVar = c.votes.find((v) => v.signal === "css-var-brand") ?? c.votes.find((v) => v.signal === "css-var");
    if (brandVar?.evidence.detail) c.varName = brandVar.evidence.detail.split(":")[0];
  }
  // A color seen only in the screenshot is often a photo or anti-aliasing: damp it.
  for (const c of out) if (c.signals.size === 1 && c.signals.has("screenshot")) c.score *= 0.35;
  return out.sort((a, b) => b.score - a.score);
}

// ---------------------------------------------------------------------------
// Roles

const sig = (c: Cluster, ...s: Signal[]) => sumBy(s, (x) => c.signals.get(x) ?? 0);

/** Diminishing returns: forty footer links shouldn't outvote one logo. */
function damp(x: number, knee = 8): number {
  return x <= knee ? x : knee + Math.sqrt(x - knee) * 2;
}

function brandScore(c: Cluster): number {
  // How strongly a color behaves like a brand color (interactive, named, logo).
  const interactive = damp(sig(c, "button-bg") * 1.5, 20) + damp(sig(c, "link")) + damp(sig(c, "button-border")) + damp(sig(c, "button-text") * 0.5);
  // Design systems alias one shade to many variables; count the claim, not the aliases.
  const named = damp(sig(c, "css-var-brand"), 6) * 2 + sig(c, "theme-color") * 2 + sig(c, "logo") * 2;
  // Colored headings are a deliberate brand choice; colored body text usually isn't.
  const ambient = damp(sig(c, "heading")) + damp(sig(c, "badge", "gradient") * 0.6) + damp(sig(c, "section-bg", "header-bg", "card-bg") * 0.5) + sig(c, "screenshot") * 0.4;
  const multiPage = c.pages.size > 1 ? 1.25 : 1;
  return (interactive + named + ambient) * multiPage;
}

function assignRoles(clusters: Cluster[], home: PageSnapshot): Colors["roles"] {
  const used = new Set<string>();
  const take = (c: Cluster | undefined) => {
    if (!c) return null;
    used.add(c.hex);
    return c.hex;
  };
  const free = (c: Cluster) => !used.has(c.hex);

  // Background: the page canvas, as computed.
  const bgCluster = clusters.find((c) => deltaE(c.hex, home.rootBackground) < MERGE_DISTANCE);
  const background = take(bgCluster) ?? home.rootBackground;
  used.add(background);
  const darkMode = lightness(background) < 0.5;

  // Text: heaviest text/heading color with real contrast against the background.
  const textScore = (c: Cluster) => sig(c, "text") + sig(c, "heading") * 0.7;
  const textCandidates = clusters
    .filter((c) => free(c) && textScore(c) > 0 && deltaE(c.hex, background) > 0.25 && chroma(c.hex) < 0.08)
    .sort((a, b) => textScore(b) - textScore(a));
  // Among the heavy hitters, the highest-contrast one is the text color; the rest are muted.
  const topText = textScore(textCandidates[0] ?? ({ signals: new Map() } as Cluster));
  const textC = textCandidates
    .filter((c) => textScore(c) >= topText * 0.35)
    .sort((a, b) => wcag(b.hex, background).ratio - wcag(a.hex, background).ratio)[0];
  const text = take(textC);

  // Primary: most brand-like chromatic color. Monochrome brands fall back to the
  // dominant button fill (Vercel, Apple, Notion are black-and-white on purpose).
  // A brand-named variable can stand on its own only when the site names exactly one
  // chromatic brand color (Linear). A whole --brand-* palette (Discord) must be judged by use.
  // Tiered: one color named "brand" is unambiguous even if another is named "primary".
  const namedAt = (c: Cluster, tier: number) => c.votes.some((v) => v.signal === "css-var-brand" && brandVarWeight(v.evidence.detail?.split(":")[0] ?? "") >= tier);
  const chromaticClusters = clusters.filter((c) => chroma(c.hex) >= 0.045);
  const soleBrand = [6, 4].map((tier) => chromaticClusters.filter((c) => namedAt(c, tier))).find((xs) => xs.length > 0);
  const unambiguous = soleBrand?.length === 1 ? soleBrand[0]! : null;
  // A brand color must be *used* somewhere visible, not only declared in CSS.
  const seenInUse = (c: Cluster) => sig(c, "button-bg", "link", "button-border", "button-text", "heading", "badge", "logo", "theme-color", "header-bg", "section-bg", "card-bg") > 0.5;
  const chromatic = clusters
    .filter((c) => free(c) && chroma(c.hex) >= 0.045 && (seenInUse(c) || c === unambiguous))
    .map((c) => ({ c, s: brandScore(c) }))
    .sort((a, b) => b.s - a.s);
  const buttonFill = clusters.filter((c) => c.hex !== background && sig(c, "button-bg") > 0).sort((a, b) => sig(b, "button-bg") - sig(a, "button-bg"))[0];
  let primaryC = chromatic[0]?.s && chromatic[0].s >= 4 ? chromatic[0].c : undefined;
  if (!primaryC && buttonFill && sig(buttonFill, "button-bg") >= 8) primaryC = buttonFill;
  if (!primaryC && chromatic[0] && chromatic[0].s >= 2) primaryC = chromatic[0].c;
  // The site's own main button outranks a color it barely uses: when one fill clearly
  // dominates the buttons (Notion's black, Letter's ink), that fill is the primary.
  const fills = (c: Cluster | undefined) => (c ? sig(c, "button-bg") : 0);
  // Pale gray and white fills are secondary-button styling, not a brand choice.
  const bold = (c: Cluster) => chroma(c.hex) >= 0.045 || lightness(c.hex) < 0.35;
  if (primaryC && buttonFill && primaryC !== buttonFill && bold(buttonFill) && fills(buttonFill) >= 24 && fills(buttonFill) >= 3 * Math.max(fills(primaryC), 4)) primaryC = buttonFill;
  // Nothing colorful and no filled buttons: the brand is its ink color.
  if (!primaryC) primaryC = textC;
  // Monochrome brands can share the primary with the text color; that's the truth for them.
  const primary = primaryC ? (used.add(primaryC.hex), primaryC.hex) : null;

  // Secondary and accent: next distinct chromatic colors, by brand score.
  // Tints and shades of the primary belong to its scale, not to a second brand color.
  const distinct = (c: Cluster) =>
    [text, background].every((h) => !h || deltaE(c.hex, h) > 0.09) &&
    (!primary || isNeutral(primary) || hueDistance(c.hex, primary) > 28);
  const restChromatic = chromatic.filter(({ c }) => free(c) && distinct(c) && chroma(c.hex) >= 0.07 && brandScore(c) >= 1.5);
  const secondaryC = restChromatic[0]?.c;
  const secondary = take(secondaryC);
  // Accent: the most saturated of what's left (highlights, badges, gradients).
  const accentC = restChromatic
    .slice(1)
    .filter(({ c }) => !secondary || hueDistance(c.hex, secondary) > 28)
    .sort((a, b) => chroma(b.c.hex) * Math.sqrt(b.s) - chroma(a.c.hex) * Math.sqrt(a.s))[0]?.c;
  const accent = take(accentC);

  // Surface: second background tone (cards, alternating sections), near the background.
  const surfaceC = clusters
    .filter((c) => free(c) && sig(c, "section-bg", "card-bg", "header-bg") > 0.5 && deltaE(c.hex, background) > 0.01)
    .filter((c) => (darkMode ? lightness(c.hex) < 0.6 : lightness(c.hex) > 0.75) && chroma(c.hex) < 0.08)
    .sort((a, b) => sig(b, "section-bg", "card-bg", "header-bg") - sig(a, "section-bg", "card-bg", "header-bg"))[0];
  const surface = take(surfaceC);

  // Muted: secondary text color, lower contrast than text but still readable.
  const mutedC = clusters
    .filter((c) => free(c) && sig(c, "text", "link", "heading") > 0.5 && chroma(c.hex) < 0.06)
    .filter((c) => !text || deltaE(c.hex, text) > 0.05)
    .filter((c) => wcag(c.hex, background).ratio >= 2.2)
    .sort((a, b) => sig(b, "text") - sig(a, "text"))[0];
  const muted = take(mutedC);

  return { primary, secondary, accent, background, surface, text, muted };
}

// ---------------------------------------------------------------------------
// Presentation helpers

const SIGNAL_LABEL: Record<Signal, string> = {
  "button-bg": "button background",
  "button-text": "button text",
  "button-border": "button outline",
  link: "link text",
  heading: "heading text",
  text: "body text",
  "section-bg": "section background",
  "card-bg": "card background",
  "header-bg": "header background",
  badge: "badge",
  border: "border",
  gradient: "gradient",
  "css-var-brand": "brand CSS variable",
  "css-var": "CSS variable",
  "theme-color": "theme-color meta",
  logo: "logo",
  "logo-palette": "logo (multi-color)",
  screenshot: "screenshot",
};

function usageOf(c: Cluster): string[] {
  return [...c.signals.entries()]
    .sort((a, b) => b[1] - a[1])
    .filter(([s, w]) => w >= 0.5 && s !== "css-var")
    .slice(0, 4)
    .map(([s]) => SIGNAL_LABEL[s]);
}

function topEvidence(c: Cluster): Evidence[] {
  // One piece of evidence per signal type, strongest first, so the trail is varied.
  const best = new Map<Signal, Vote>();
  for (const v of [...c.votes].sort((a, b) => b.weight - a.weight)) if (!best.has(v.signal)) best.set(v.signal, v);
  return [...best.values()].slice(0, 4).map((v) => v.evidence);
}

function confidenceOf(c: Cluster, role: ColorRole | undefined): number {
  const independent = [...c.signals.keys()].filter((s) => s !== "css-var" && (c.signals.get(s) ?? 0) >= 1).length;
  let conf = 0.35 + 0.12 * Math.min(independent, 4) + (c.pages.size > 1 ? 0.1 : 0);
  if (role === "background" || role === "text") conf += 0.1;
  if (c.signals.has("css-var-brand") || c.signals.has("logo")) conf += 0.05;
  return round(Math.min(0.97, conf));
}

function rolePriority(role: ColorRole): number {
  return ["primary", "secondary", "accent", "background", "surface", "text", "muted", "border", "other"].indexOf(role);
}

function sumBy<T>(xs: T[], f: (x: T) => number) {
  let s = 0;
  for (const x of xs) s += f(x);
  return s;
}

function dedupeBy<T>(xs: T[], key: (x: T) => string): T[] {
  const seen = new Set<string>();
  return xs.filter((x) => (seen.has(key(x)) ? false : (seen.add(key(x)), true)));
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Why a primary was chosen: the chromatic candidates by brand score, with their signals. For debugging and evals. */
export function explainPrimary(site: SiteSnapshot, n = 6) {
  const votes: Vote[] = [];
  for (const page of site.pages) votes.push(...pageVotes(page, page.kind === "home" ? 1 : 0.5));
  return cluster(votes)
    .filter((c) => chroma(c.hex) >= 0.045 || sig(c, "button-bg") > 0)
    .map((c) => ({ hex: c.hex, brand: round(brandScore(c)), signals: Object.fromEntries([...c.signals].map(([k, v]) => [k, round(v)])) }))
    .sort((a, b) => b.brand - a.brand)
    .slice(0, n);
}
