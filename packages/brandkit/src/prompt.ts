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
    const logo = kit.logo.primary;
    if (logo) lines.push(`Logo: ${logo.url ?? `inline SVG ${logo.kind}`}${logo.variant !== "unknown" ? ` (for ${logo.variant} backgrounds)` : ""}.`);
  }
  lines.push("</brand>");
  return lines.join("\n");
}
