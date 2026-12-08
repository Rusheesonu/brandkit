import { lightness } from "./color.js";
import type { BrandKit } from "./schema.js";

/**
 * A compact, paste-anywhere system prompt block (~300-500 tokens) that gives any agent
 * enough of the brand to write or design on-brand. Dense on purpose: no prose an
 * agent would have to skim past.
 */
export function brandPrompt(kit: BrandKit, opts: { for?: "writing" | "design" | "both" } = {}): string {
  const mode = opts.for ?? "both";
  const r = kit.colors.roles;
  const v = kit.voice;
  const fonts = kit.typography.fonts;
  const lines: string[] = [];
  lines.push(`<brand name="${kit.name}" domain="${kit.domain}" source="brandkit ${kit.schemaVersion}, extracted ${kit.extractedAt.slice(0, 10)}">`);
  if (kit.description) lines.push(`About: ${kit.description}`);
  if (mode !== "writing") lines.push("", ...applyRules(kit));

  if (mode !== "design") {
    lines.push("", "## Voice");
    if (v.summary) lines.push(v.summary);
    if (v.traits.length) lines.push(`Traits: ${v.traits.map((t) => t.trait).join(", ")}.`);
    const s = v.sentenceStyle;
    lines.push(
      `Style: ~${Math.round(s.avgWords)} words per sentence, reading grade ${Math.round(s.readingGrade)}, ${
        { second: 'speaks to the reader as "you"', "first-plural": 'speaks as "we"', third: "speaks in third person", mixed: 'mixes "we" and "you"' }[s.person]
      }, ${s.headlineCase}-case headlines.${s.notes ? ` ${s.notes}` : ""}`,
    );
    if (v.do.length) lines.push(`Do: ${v.do.join(" · ")}`);
    if (v.dont.length) lines.push(`Don't: ${v.dont.join(" · ")}`);
    if (v.vocabulary.prefer.length) lines.push(`Words they use: ${v.vocabulary.prefer.slice(0, 10).join(", ")}`);
    if (v.vocabulary.avoid.length) lines.push(`Words to avoid: ${v.vocabulary.avoid.join(", ")}`);
    if (v.examples.length) {
      lines.push("Real lines from their site:");
      for (const e of v.examples) lines.push(`- "${e.quote}"`);
    }
  }

  if (mode !== "writing") {
    lines.push("", "## Visual");
    const roleLine = (Object.entries(r) as [string, string | null][])
      .filter(([, hex]) => hex)
      .map(([role, hex]) => `${role} ${hex}`)
      .join(", ");
    lines.push(`Colors: ${roleLine}.`);
    const onPrimary = kit.colors.contrast.find((c) => c.background === r.primary && c.aa);
    if (onPrimary) lines.push(`Text on primary: ${onPrimary.foreground} (${onPrimary.ratio}:1).`);
    if (fonts.length) {
      lines.push(
        `Type: ${fonts
          .map((f) => `${f.role} "${f.family}"${f.weights.length ? ` ${f.weights.join("/")}` : ""}${f.source.kind === "google-fonts" ? " (Google Fonts)" : ""}`)
          .join("; ")}.`,
      );
    }
    const scale = kit.typography.scale.map((s) => `${s.role} ${s.px}px`).join(", ");
    if (scale) lines.push(`Scale: ${scale}${kit.typography.lineHeight ? `, body line-height ${kit.typography.lineHeight}` : ""}.`);
    const vis = kit.visual;
    lines.push(
      `Shape: ${vis.cornerRadius.style} corners${vis.cornerRadius.px !== null ? ` (${vis.cornerRadius.px}px)` : ""}, ${vis.shadows} shadows, ${vis.density} layout${vis.gradients ? ", uses gradients" : ""}.`,
    );
    if (vis.imagery) lines.push(`Imagery: ${vis.imagery}`);
    if (vis.iconography) lines.push(`Icons: ${vis.iconography}.`);
    if (vis.motifs.length) lines.push(`Motifs: ${vis.motifs.join(", ")}.`);
    if (vis.layout?.length) lines.push(`Layout:\n${vis.layout.map((l) => `- ${l}`).join("\n")}`);
    const logo = kit.logo.primary;
    if (logo) lines.push(`Logo: ${logo.url ?? `inline SVG ${logo.kind}`}${logo.variant !== "unknown" ? ` (for ${logo.variant} backgrounds)` : ""}.`);
  }
  lines.push("</brand>");
  return lines.join("\n");
}

/**
 * What to do with the values, not just what they are. A palette alone leaves the agent to
 * guess which color fills the button and whether the page is light or dark, and agents
 * guess from habit (a white button, a dark hero) rather than from the brand.
 */
function applyRules(kit: BrandKit): string[] {
  const r = kit.colors.roles;
  const font = (role: string) => kit.typography.fonts.find((f) => f.role === role);
  const stack = (f: ReturnType<typeof font>) =>
    f ? [...new Set([`"${f.family}"`, ...f.fallbacks.map((x) => (/\s/.test(x) && !/^["']/.test(x) ? `"${x}"` : x))])].join(", ") : null;
  const out = ["## Apply these exactly"];
  if (r.background) out.push(`- Page background ${r.background}: a ${isDark(r.background) ? "dark" : "light"} page. Keep it ${isDark(r.background) ? "dark" : "light"}, including the hero.`);
  if (r.text) out.push(`- Headlines and body text in ${r.text}${r.muted ? `; secondary text in ${r.muted}` : ""}.`);
  if (r.primary) {
    const on = kit.colors.contrast.find((c) => c.background === r.primary && c.aa)?.foreground;
    out.push(`- Main call to action: a button filled with ${r.primary}${on ? `, text ${on}` : ""}. Secondary actions are outlined or plain, never a new color.`);
  }
  const extras = [r.secondary, r.accent].filter(Boolean);
  if (extras.length) out.push(`- ${extras.join(" and ")} only for small accents, never for the page or the main button.`);
  const heading = font("heading") ?? font("display");
  const body = font("body") ?? heading;
  if (heading) out.push(`- Headings: font-family: ${stack(heading)}.`);
  if (body) out.push(`- Body: font-family: ${stack(body)}.`);
  if (font("display") && font("heading")) out.push(`- "${font("display")!.family}" is a display face: at most one oversized word or numeral, never the headline.`);
  out.push("- Use these hex values and family names as written; don't swap in a similar color or a popular font.");
  return out;
}

function isDark(hex: string): boolean {
  return lightness(hex) < 0.5;
}
