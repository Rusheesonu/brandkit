import { z } from "zod";
import { deltaE, parseHex, toHex, wcag } from "./color.js";
import { sentences } from "./extract/voice.js";
import type { LlmProvider } from "./llm/provider.js";
import type { BrandKit } from "./schema.js";

/**
 * check_on_brand: deterministic checks first (colors by perceptual distance, copy by
 * measurable rules), with an optional model pass for the judgment calls on copy.
 */

export interface Fix {
  issue: string;
  fix: string;
  severity: "high" | "medium" | "low";
}

export interface OnBrandReport {
  score: number; // 0-100
  verdict: "on-brand" | "close" | "off-brand";
  colors?: { input: string; nearest: string; role: string; deltaE: number; status: "match" | "close" | "off" }[];
  text?: { checks: { rule: string; pass: boolean; detail: string }[]; rewrite?: string };
  fixes: Fix[];
}

const CLICHES = [
  "leverage", "synergy", "synergies", "cutting-edge", "cutting edge", "world-class", "best-in-class", "best in class",
  "seamless", "seamlessly", "revolutionary", "revolutionize", "game-changer", "game changing", "game-changing",
  "next-generation", "next generation", "state-of-the-art", "robust", "holistic", "paradigm", "disruptive",
  "unlock the power", "take it to the next level", "in today's fast-paced", "one-stop shop", "empower",
];

export function checkColors(kit: BrandKit, colors: string[]): { results: NonNullable<OnBrandReport["colors"]>; fixes: Fix[]; score: number } {
  const brand = kit.colors.palette.map((p) => ({ hex: p.hex, role: p.role }));
  const results: NonNullable<OnBrandReport["colors"]> = [];
  const fixes: Fix[] = [];
  for (const raw of colors) {
    const rgb = parseHex(raw);
    if (!rgb) {
      fixes.push({ issue: `"${raw}" is not a hex color`, fix: "Pass colors as #rrggbb", severity: "low" });
      continue;
    }
    const hex = toHex(rgb);
    const nearest = brand.map((b) => ({ ...b, d: deltaE(hex, b.hex) })).sort((a, b) => a.d - b.d)[0];
    if (!nearest) continue;
    const status = nearest.d < 0.02 ? "match" : nearest.d < 0.08 ? "close" : "off";
    results.push({ input: hex, nearest: nearest.hex, role: nearest.role, deltaE: Math.round(nearest.d * 1000) / 1000, status });
    if (status === "close") fixes.push({ issue: `${hex} is near but not exactly the brand's ${nearest.role} ${nearest.hex}`, fix: `Use ${nearest.hex}`, severity: "medium" });
    if (status === "off") {
      const role = kit.colors.roles;
      fixes.push({ issue: `${hex} is not in the brand palette`, fix: `Use ${nearest.hex} (${nearest.role})${role.primary && role.primary !== nearest.hex ? `, or the primary ${role.primary} for emphasis` : ""}`, severity: "high" });
    }
  }
  // If two colors are given, check they can sit together as text on background.
  if (results.length === 2) {
    const c = wcag(results[0]!.input, results[1]!.input);
    if (!c.aa) fixes.push({ issue: `${c.foreground} on ${c.background} has contrast ${c.ratio}:1, below WCAG AA 4.5:1`, fix: `Pair text with ${kit.colors.roles.text ?? "#000000"} on ${kit.colors.roles.background ?? "#ffffff"}`, severity: c.aaLarge ? "medium" : "high" });
  }
  const per = results.map((r) => (r.status === "match" ? 1 : r.status === "close" ? 0.7 : Math.max(0, 0.4 - r.deltaE)));
  return { results, fixes, score: per.length ? (per.reduce((a, b) => a + b, 0) / per.length) * 100 : 100 };
}

export function checkTextRules(kit: BrandKit, text: string): { checks: { rule: string; pass: boolean; detail: string }[]; fixes: Fix[] } {
  const checks: { rule: string; pass: boolean; detail: string }[] = [];
  const fixes: Fix[] = [];
  const v = kit.voice;
  const lower = text.toLowerCase();

  const sents = sentences(text).length ? sentences(text) : [text];
  const avg = sents.reduce((s, x) => s + x.split(/\s+/).length, 0) / sents.length;
  const target = v.sentenceStyle.avgWords || 15;
  const lengthOk = avg <= target * 1.5 + 3;
  checks.push({ rule: "sentence length", pass: lengthOk, detail: `${avg.toFixed(1)} words per sentence; the brand averages ${target}` });
  if (!lengthOk) fixes.push({ issue: `Sentences run long (${avg.toFixed(0)} words vs ${target})`, fix: "Split long sentences; one idea each", severity: "medium" });

  const you = (lower.match(/\b(you|your)\b/g) ?? []).length;
  const we = (lower.match(/\b(we|our|us)\b/g) ?? []).length;
  if (v.sentenceStyle.person === "second" && we > you && we >= 2) {
    checks.push({ rule: "point of view", pass: false, detail: `Talks about "we" ${we}x, "you" ${you}x; the brand speaks to the reader` });
    fixes.push({ issue: "Copy is about the company, not the reader", fix: 'Rewrite around "you": what the reader gets', severity: "medium" });
  } else {
    checks.push({ rule: "point of view", pass: true, detail: `we ${we}, you ${you}; brand style: ${v.sentenceStyle.person}` });
  }

  const avoid = [...new Set([...v.vocabulary.avoid.map((w) => w.toLowerCase()), ...CLICHES])].filter((w) => !v.vocabulary.prefer.some((p) => p.toLowerCase() === w));
  const hits = avoid.filter((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text));
  checks.push({ rule: "avoided words", pass: hits.length === 0, detail: hits.length ? `Found: ${hits.join(", ")}` : "None found" });
  for (const h of hits.slice(0, 4)) fixes.push({ issue: `"${h}" sounds off-brand`, fix: v.vocabulary.prefer.length ? `Say the concrete thing instead; the brand uses words like ${v.vocabulary.prefer.slice(0, 3).map((p) => `"${p}"`).join(", ")}` : "Say the concrete thing instead", severity: "medium" });

  const bangs = (text.match(/!/g) ?? []).length;
  const brandBangs = v.examples.some((e) => e.quote.includes("!"));
  if (bangs > 0 && !brandBangs) {
    checks.push({ rule: "exclamation marks", pass: false, detail: `${bangs} found; the brand's copy doesn't use them` });
    fixes.push({ issue: "Exclamation marks", fix: "Remove them; let the claim carry the energy", severity: "low" });
  }

  const isHeadline = sents.length === 1 && text.split(/\s+/).length <= 12 && !/[.]$/.test(text.trim());
  if (isHeadline && v.sentenceStyle.headlineCase === "sentence") {
    const words = text.split(/\s+/).filter((w) => w.length > 3);
    const titled = words.length >= 3 && words.filter((w) => /^[A-Z]/.test(w)).length >= words.length - 1;
    checks.push({ rule: "headline case", pass: !titled, detail: titled ? "Title Case; the brand writes sentence-case headlines" : "Sentence case" });
    if (titled) fixes.push({ issue: "Title Case headline", fix: "Use sentence case: capitalize only the first word and proper nouns", severity: "low" });
  }
  return { checks, fixes };
}

const TextJudge = z.object({
  score: z.number().describe("0-100, how on-brand the text is"),
  issues: z.array(z.object({ issue: z.string(), fix: z.string(), severity: z.enum(["high", "medium", "low"]) })),
  rewrite: z.string(),
});

export async function checkOnBrand(
  kit: BrandKit,
  input: { text?: string; colors?: string[] },
  provider?: LlmProvider | null,
): Promise<OnBrandReport> {
  const fixes: Fix[] = [];
  const scores: number[] = [];
  const report: OnBrandReport = { score: 100, verdict: "on-brand", fixes };

  if (input.colors?.length) {
    const c = checkColors(kit, input.colors);
    report.colors = c.results;
    fixes.push(...c.fixes);
    scores.push(c.score);
  }

  if (input.text?.trim()) {
    const t = checkTextRules(kit, input.text);
    fixes.push(...t.fixes);
    let textScore = (t.checks.filter((c) => c.pass).length / Math.max(1, t.checks.length)) * 100;
    report.text = { checks: t.checks };
    if (provider && kit.voice.source === "llm") {
      try {
        const res = await provider.complete({
          task: "check@1",
          system: `You review copy against a brand's voice guidelines. Score 0-100 and list specific issues with concrete fixes (quote the problem words). Then rewrite the text on-brand, same meaning and similar length.\n\n${voiceBlock(kit)}`,
          content: [{ type: "text", text: `<text>\n${input.text.slice(0, 4000)}\n</text>` }],
          schema: TextJudge,
          maxOutputTokens: 900,
        });
        textScore = textScore * 0.4 + res.data.score * 0.6;
        fixes.push(...res.data.issues.slice(0, 6));
        report.text.rewrite = res.data.rewrite;
      } catch {
        /* rules-only result is still useful */
      }
    }
    scores.push(textScore);
  }

  report.score = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 100;
  report.verdict = report.score >= 80 ? "on-brand" : report.score >= 55 ? "close" : "off-brand";
  const order = { high: 0, medium: 1, low: 2 };
  report.fixes = fixes.sort((a, b) => order[a.severity] - order[b.severity]);
  return report;
}

function voiceBlock(kit: BrandKit): string {
  const v = kit.voice;
  return [
    `Brand: ${kit.name}`,
    v.summary && `Voice: ${v.summary}`,
    v.traits.length && `Traits: ${v.traits.map((t) => `${t.trait} (${t.description})`).join("; ")}`,
    v.do.length && `Do: ${v.do.join("; ")}`,
    v.dont.length && `Don't: ${v.dont.join("; ")}`,
    v.vocabulary.prefer.length && `Prefer: ${v.vocabulary.prefer.join(", ")}`,
    v.vocabulary.avoid.length && `Avoid: ${v.vocabulary.avoid.join(", ")}`,
    v.examples.length && `Real examples:\n${v.examples.map((e) => `- "${e.quote}"`).join("\n")}`,
  ]
    .filter(Boolean)
    .join("\n");
}
