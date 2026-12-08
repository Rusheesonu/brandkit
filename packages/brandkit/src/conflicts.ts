/**
 * Compare what a brand's website renders with what its design tokens declare.
 * Every item cites both sides, and nothing is "fixed": like a code review, the
 * report says where sources disagree and leaves the decision to a person.
 */
import { z } from "zod";
import { deltaE, isNeutral } from "./color.js";
import { familyKey } from "./extract/typography.js";
import type { BrandKit } from "./schema.js";
import type { RepoToken, RepoTokens } from "./sources/repo.js";

export const CONFLICTS_VERSION = "1.0" as const;

/** Same color, allowing for rounding and color-space conversion. */
export const SAME = 0.02;
/** Visibly close: probably the same intent, rendered or declared slightly differently. */
export const NEAR = 0.06;

const Side = z.object({ value: z.string(), name: z.string().optional(), where: z.string(), url: z.string().optional() });

export const ConflictItem = z.object({
  subject: z.string().describe('e.g. "primary", "background", "heading font"'),
  status: z.enum(["agrees", "drift", "site-only", "repo-only"]),
  site: Side.nullable(),
  repo: Side.nullable(),
  deltaE: z.number().nullable(),
  note: z.string(),
});
export type ConflictItem = z.infer<typeof ConflictItem>;

export const ConflictReport = z.object({
  version: z.literal(CONFLICTS_VERSION),
  domain: z.string(),
  repo: z.string(),
  sha: z.string().nullable(),
  checkedAt: z.string(),
  summary: z.object({ agrees: z.number(), drift: z.number(), siteOnly: z.number(), repoOnly: z.number() }),
  items: z.array(ConflictItem),
  warnings: z.array(z.string()),
});
export type ConflictReport = z.infer<typeof ConflictReport>;

/** Token names that claim a role, so a different value there is drift, not just absence. */
const ROLE_NAMES: Record<string, RegExp> = {
  primary: /brand|primary|cta/i,
  secondary: /secondary|brand-2|accent/i,
  accent: /accent|highlight|brand-2/i,
  background: /(^|[-_.])(bg|background|canvas|page|base)([-_.]|$)|background/i,
  text: /(^|[-_.])(text|fg|foreground|ink|body|content)([-_.]|$)/i,
};
// Scale steps and states are palette entries, not role claims.
const NOT_ROLE = /hover|active|pressed|focus|disabled|subtle|muted|light|dark|\d{2,3}$|alpha|shadow|border|ring|overlay/i;

function siteSide(kit: BrandKit, hex: string): z.infer<typeof Side> {
  const c = kit.colors.palette.find((p) => p.hex === hex);
  const e = c?.evidence[0];
  return { value: hex, where: e ? `${e.selector ?? e.method}${e.detail ? ` (${e.detail})` : ""}` : "rendered page", url: e?.source };
}
const repoSide = (t: RepoToken) => ({ value: t.value, name: t.name, where: `${t.file}:${t.line}`, url: t.url });

function nearest(hex: string, tokens: RepoToken[]): { t: RepoToken; d: number } | null {
  let best: { t: RepoToken; d: number } | null = null;
  for (const t of tokens) {
    const d = deltaE(hex, t.value);
    // On ties prefer the token whose name claims a role: "brand-primary" over "blue-500".
    if (!best || d < best.d - 1e-6 || (Math.abs(d - best.d) < 1e-6 && ROLE_NAMES.primary!.test(t.name) && !ROLE_NAMES.primary!.test(best.t.name))) best = { t, d };
  }
  return best;
}

export function reconcile(kit: BrandKit, repo: RepoTokens, now = new Date()): ConflictReport {
  const colors = repo.tokens.filter((t) => t.kind === "color");
  const fonts = repo.tokens.filter((t) => t.kind === "font");
  const items: ConflictItem[] = [];

  for (const role of ["primary", "secondary", "accent", "background", "text"] as const) {
    const hex = kit.colors.roles[role];
    if (!hex) continue;
    const near = nearest(hex, colors);
    if (near && near.d <= SAME) {
      items.push({ subject: role, status: "agrees", site: siteSide(kit, hex), repo: repoSide(near.t), deltaE: round(near.d), note: `The site's ${role} is declared as ${near.t.name}.` });
      continue;
    }
    if (near && near.d <= NEAR) {
      items.push({
        subject: role,
        status: "drift",
        site: siteSide(kit, hex),
        repo: repoSide(near.t),
        deltaE: round(near.d),
        note: `Close but not equal: the site renders ${hex}, the nearest token is ${near.t.name} ${near.t.value}.`,
      });
      continue;
    }
    const claimants = colors.filter((t) => ROLE_NAMES[role]!.test(t.name) && !NOT_ROLE.test(t.name));
    const claim = nearest(hex, claimants);
    if (claim && (role === "background" || role === "text" || !isNeutral(claim.t.value) || isNeutral(hex))) {
      items.push({
        subject: role,
        status: "drift",
        site: siteSide(kit, hex),
        repo: repoSide(claim.t),
        deltaE: round(claim.d),
        note: `The repo names ${claim.t.name} ${claim.t.value}, but the site renders ${hex} as its ${role}.`,
      });
    } else {
      items.push({ subject: role, status: "site-only", site: siteSide(kit, hex), repo: near ? repoSide(near.t) : null, deltaE: near ? round(near.d) : null, note: `No token declares the site's ${role} ${hex}${near ? `; closest is ${near.t.name} ${near.t.value}` : ""}.` });
    }
  }

  // Brand-named tokens the site never renders: declared, but nobody uses them (or the site moved on).
  const rendered = kit.colors.palette.map((p) => p.hex);
  // Only a match or a drift "uses" a token; a site-only item merely names the closest one.
  const reported = new Set(items.filter((i) => i.status === "agrees" || i.status === "drift").map((i) => i.repo?.name));
  for (const t of colors) {
    if (!/brand|primary/i.test(t.name) || NOT_ROLE.test(t.name) || reported.has(t.name)) continue;
    if (rendered.some((h) => deltaE(h, t.value) <= SAME * 2)) continue;
    items.push({ subject: t.name, status: "repo-only", site: null, repo: repoSide(t), deltaE: null, note: `${t.name} ${t.value} is declared but not rendered on the pages read.` });
    reported.add(t.name);
    if (items.filter((i) => i.status === "repo-only").length >= 5) break;
  }

  for (const role of ["heading", "body", "mono"] as const) {
    const f = kit.typography.fonts.find((x) => x.role === role);
    if (!f) continue;
    const match = fonts.find((t) => sameFamily(t.value, f.family));
    const site = { value: f.family, where: f.evidence[0]?.selector ?? `${role} text`, url: f.evidence[0]?.source };
    if (match) {
      items.push({ subject: `${role} font`, status: "agrees", site, repo: repoSide(match), deltaE: null, note: `${f.family} is declared as ${match.name}.` });
      continue;
    }
    const wantName = role === "mono" ? /mono|code/i : role === "heading" ? /head|display|title|sans|brand|primary/i : /body|text|sans|base|primary|default/i;
    const claim = fonts.find((t) => wantName.test(t.name) && (role === "mono") === /mono|code/i.test(t.name));
    items.push(
      claim
        ? { subject: `${role} font`, status: "drift", site, repo: repoSide(claim), deltaE: null, note: `The repo's ${claim.name} is ${claim.value}, but the site's ${role} text renders in ${f.family}.` }
        : { subject: `${role} font`, status: "site-only", site, repo: null, deltaE: null, note: `No font token declares ${f.family}.` },
    );
  }

  const count = (s: ConflictItem["status"]) => items.filter((i) => i.status === s).length;
  return ConflictReport.parse({
    version: CONFLICTS_VERSION,
    domain: kit.domain,
    repo: repo.repo,
    sha: repo.sha,
    checkedAt: now.toISOString(),
    summary: { agrees: count("agrees"), drift: count("drift"), siteOnly: count("site-only"), repoOnly: count("repo-only") },
    items,
    warnings: repo.warnings,
  });
}

const round = (x: number) => Math.round(x * 1000) / 1000;

/**
 * Same family, written differently: "BBC Reith Serif" ~ "ReithSerif", "Mona Sans VF" ~ "Mona Sans".
 * One name may contain the other only when the extra part is a vendor prefix or a format
 * suffix; "Mona Sans Mono" is a different family from "Mona Sans".
 */
const NOISE = /^(bbc|ff|tt|gt|abc|twk|ibm|vf|variable|var|web|webfont|std|lt|w0\d|w1\d|regular)+$/;
export function sameFamily(a: string, b: string): boolean {
  const k = (x: string) => familyKey(x).replace(/[\s_-]+/g, "");
  const [x, y] = [k(a), k(b)];
  if (x.length < 3 || y.length < 3 || /^[$@]|^--/.test(a) || /^[$@]|^--/.test(b)) return false;
  if (x === y) return true;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  const at = long.indexOf(short);
  return at >= 0 && NOISE.test(long.slice(0, at) + long.slice(at + short.length));
}
